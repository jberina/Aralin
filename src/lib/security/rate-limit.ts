import crypto from "crypto";
import type { NextRequest, NextResponse } from "next/server";

const QUOTA_COOKIE_NAME = "aralin_guest_quota";
const DEFAULT_DAILY_LIMIT = 4;
const GRADE_DAILY_LIMIT = 40;
const GENERATION_TOKEN_TTL_MS = 1000 * 60 * 20; // 20 minutes to finish summary + cards + quiz

export interface QuotaState {
  used: number;
  limit: number;
  remaining: number;
  resetAt: string; // ISO midnight UTC
  dayKey: string;
}

export interface RateLimitStore {
  getCount(key: string): Promise<number>;
  increment(key: string, ttlSeconds: number): Promise<number>;
}

/**
 * Zero-infra in-memory store for single-instance/local v1 deploys.
 * Swap to an Upstash Redis implementation behind RateLimitStore for multi-instance production.
 */
class MemoryRateLimitStore implements RateLimitStore {
  private buckets = new Map<string, { count: number; expiresAt: number }>();

  async getCount(key: string): Promise<number> {
    const entry = this.buckets.get(key);
    if (!entry) return 0;
    if (Date.now() > entry.expiresAt) {
      this.buckets.delete(key);
      return 0;
    }
    return entry.count;
  }

  async increment(key: string, ttlSeconds: number): Promise<number> {
    const now = Date.now();
    const existing = this.buckets.get(key);
    if (!existing || now > existing.expiresAt) {
      this.buckets.set(key, {
        count: 1,
        expiresAt: now + ttlSeconds * 1000,
      });
      return 1;
    }
    existing.count += 1;
    return existing.count;
  }
}

// Keep singleton across hot reloads in dev
const globalStore = globalThis as unknown as {
  __aralinRateLimitStore?: RateLimitStore;
  __aralinFallbackSecret?: string;
};

const store: RateLimitStore =
  globalStore.__aralinRateLimitStore ?? new MemoryRateLimitStore();
globalStore.__aralinRateLimitStore = store;

function getSigningSecret(): string {
  if (process.env.RATE_LIMIT_SECRET && process.env.RATE_LIMIT_SECRET.length >= 16) {
    return process.env.RATE_LIMIT_SECRET;
  }
  if (!globalStore.__aralinFallbackSecret) {
    const apiSeed =
      process.env.GOOGLE_GENERATIVE_AI_API_KEY ||
      process.env.GEMINI_API_KEY ||
      process.env.GOOGLE_API_KEY;
    globalStore.__aralinFallbackSecret = apiSeed
      ? crypto
          .createHash("sha256")
          .update(`aralin-dev-secret:${apiSeed}`)
          .digest("hex")
      : "aralin-local-development-signing-secret-change-in-production";
  }
  return globalStore.__aralinFallbackSecret;
}

export function getDailyLessonLimit(): number {
  const parsed = Number.parseInt(process.env.GUEST_DAILY_LESSON_LIMIT ?? "", 10);
  if (Number.isFinite(parsed) && parsed >= 1 && parsed <= 50) {
    return parsed;
  }
  return DEFAULT_DAILY_LIMIT;
}

function getDayWindow(): { dayKey: string; resetAt: string; ttlSeconds: number } {
  const now = new Date();
  const dayKey = now.toISOString().slice(0, 10);
  const nextMidnight = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1, 0, 0, 0)
  );
  const ttlSeconds = Math.max(
    60,
    Math.ceil((nextMidnight.getTime() - now.getTime()) / 1000)
  );
  return {
    dayKey,
    resetAt: nextMidnight.toISOString(),
    ttlSeconds,
  };
}

function signPayload(payloadB64: string): string {
  return crypto
    .createHmac("sha256", getSigningSecret())
    .update(payloadB64)
    .digest("base64url");
}

function encodeSignedToken<T extends object>(payload: T): string {
  const payloadB64 = Buffer.from(JSON.stringify(payload), "utf8").toString(
    "base64url"
  );
  const sig = signPayload(payloadB64);
  return `${payloadB64}.${sig}`;
}

function decodeSignedToken<T>(token: string | undefined | null): T | null {
  if (!token) return null;
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [payloadB64, providedSig] = parts;
  const expectedSig = signPayload(payloadB64);

  const a = Buffer.from(providedSig, "utf8");
  const b = Buffer.from(expectedSig, "utf8");
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return null;
  }

  try {
    return JSON.parse(Buffer.from(payloadB64, "base64url").toString("utf8")) as T;
  } catch {
    return null;
  }
}

export function getClientIp(request: NextRequest): string {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) {
    const first = forwarded.split(",")[0]?.trim();
    if (first) return first;
  }
  const realIp = request.headers.get("x-real-ip")?.trim();
  if (realIp) return realIp;
  return "127.0.0.1";
}

interface QuotaCookiePayload {
  dayKey: string;
  used: number;
}

export interface GenerationTokenPayload {
  lessonJobId: string;
  dayKey: string;
  exp: number;
  ipHash: string;
}

function hashIp(ip: string): string {
  return crypto
    .createHmac("sha256", getSigningSecret())
    .update(ip)
    .digest("hex")
    .slice(0, 16);
}

export async function getGuestQuotaStatus(
  request: NextRequest
): Promise<QuotaState> {
  const { dayKey, resetAt } = getDayWindow();
  const limit = getDailyLessonLimit();
  const ip = getClientIp(request);
  const ipKey = `lesson:${dayKey}:${hashIp(ip)}`;

  const cookieToken = request.cookies.get(QUOTA_COOKIE_NAME)?.value;
  const cookieData = decodeSignedToken<QuotaCookiePayload>(cookieToken);
  const cookieUsed =
    cookieData && cookieData.dayKey === dayKey && Number.isFinite(cookieData.used)
      ? Math.max(0, cookieData.used)
      : 0;

  const ipUsed = await store.getCount(ipKey);
  const used = Math.max(cookieUsed, ipUsed);

  return {
    used,
    limit,
    remaining: Math.max(0, limit - used),
    resetAt,
    dayKey,
  };
}

/**
 * Consumes 1 lesson quota slot after /api/ingest succeeds, and returns a signed
 * generationToken so /api/generate/summary, /flashcards, and /quiz all share
 * that single lesson quota slot.
 */
export async function consumeLessonQuotaAndIssueToken(
  request: NextRequest
): Promise<
  | {
      allowed: true;
      quota: QuotaState;
      generationToken: string;
      cookieValue: string;
      ttlSeconds: number;
    }
  | {
      allowed: false;
      quota: QuotaState;
    }
> {
  const current = await getGuestQuotaStatus(request);
  const { dayKey, resetAt, ttlSeconds } = getDayWindow();

  if (current.used >= current.limit) {
    return { allowed: false, quota: current };
  }

  const ip = getClientIp(request);
  const ipHash = hashIp(ip);
  const ipKey = `lesson:${dayKey}:${ipHash}`;
  const ipUsed = await store.increment(ipKey, ttlSeconds);
  const newUsed = Math.max(current.used + 1, ipUsed);

  const nextQuota: QuotaState = {
    used: newUsed,
    limit: current.limit,
    remaining: Math.max(0, current.limit - newUsed),
    resetAt,
    dayKey,
  };

  const cookieValue = encodeSignedToken<QuotaCookiePayload>({
    dayKey,
    used: newUsed,
  });

  const generationToken = encodeSignedToken<GenerationTokenPayload>({
    lessonJobId: crypto.randomUUID(),
    dayKey,
    exp: Date.now() + GENERATION_TOKEN_TTL_MS,
    ipHash,
  });

  return {
    allowed: true,
    quota: nextQuota,
    generationToken,
    cookieValue,
    ttlSeconds,
  };
}

/**
 * Issues a signed generationToken for BYOK Open Source providers (Groq, OpenRouter,
 * DeepSeek, Custom) without consuming Aralin's daily guest quota.
 */
export function issueByokGenerationToken(request: NextRequest): string {
  const { dayKey } = getDayWindow();
  const ipHash = hashIp(getClientIp(request));
  return encodeSignedToken<GenerationTokenPayload>({
    lessonJobId: crypto.randomUUID(),
    dayKey,
    exp: Date.now() + GENERATION_TOKEN_TTL_MS,
    ipHash,
  });
}

export function attachQuotaCookie(
  response: NextResponse,
  cookieValue: string,
  ttlSeconds: number
): void {
  response.cookies.set(QUOTA_COOKIE_NAME, cookieValue, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: ttlSeconds,
  });
}

/**
 * Validates the signed generationToken on /api/generate/* endpoints.
 * Ensures each stage (summary, flashcards, quiz) can run at most once per lessonJobId.
 */
export async function verifyGenerationToken(
  request: NextRequest,
  token: string | undefined | null,
  stage: "summary" | "flashcards" | "quiz"
): Promise<{ valid: true; jobId: string } | { valid: false; reason: string }> {
  const payload = decodeSignedToken<GenerationTokenPayload>(token);
  if (!payload) {
    return {
      valid: false,
      reason: "Invalid or missing generation token. Please re-upload your notes.",
    };
  }

  if (Date.now() > payload.exp) {
    return {
      valid: false,
      reason: "Your generation session expired. Please submit your notes again.",
    };
  }

  const currentIpHash = hashIp(getClientIp(request));
  if (payload.ipHash !== currentIpHash) {
    return {
      valid: false,
      reason: "Generation token does not match this session.",
    };
  }

  const stageKey = `job:${payload.lessonJobId}:${stage}`;
  const uses = await store.increment(stageKey, 1800);
  if (uses > 2) {
    return {
      valid: false,
      reason: "This generation step was already completed for this lesson.",
    };
  }

  return { valid: true, jobId: payload.lessonJobId };
}

/**
 * Generous micro-quota for /api/grade short-answer rubric evaluations.
 */
export async function checkAndConsumeGradeQuota(
  request: NextRequest
): Promise<{ allowed: boolean; remaining: number; resetAt: string }> {
  const { dayKey, resetAt, ttlSeconds } = getDayWindow();
  const ipHash = hashIp(getClientIp(request));
  const key = `grade:${dayKey}:${ipHash}`;
  const current = await store.getCount(key);

  if (current >= GRADE_DAILY_LIMIT) {
    return { allowed: false, remaining: 0, resetAt };
  }

  const nextCount = await store.increment(key, ttlSeconds);
  return {
    allowed: true,
    remaining: Math.max(0, GRADE_DAILY_LIMIT - nextCount),
    resetAt,
  };
}
