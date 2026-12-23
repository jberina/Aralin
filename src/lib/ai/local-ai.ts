import type { MLCEngine } from "@mlc-ai/web-llm";
import {
  buildFlashcardsPrompt,
  buildGradePrompt,
  buildQuizPrompt,
  buildSummaryPrompt,
} from "./prompts";
import {
  flashcardsResponseSchema,
  gradeResponseSchema,
  lessonSummarySchema,
  quizResponseSchema,
} from "./schemas";
import {
  extractJsonBlock,
  gradeShortAnswerLocally,
  sanitizeSourceIds,
} from "./generate";
import type { LocalAiEngine } from "./provider";
import type {
  GradeResult,
  LanguageCode,
  LessonSummary,
  QuizQuestion,
  SourceChunk,
} from "@/lib/db/types";

export type WebGpuTier = "compact" | "balanced" | "powerhouse";

export interface CuratedWebGpuModel {
  id: string;
  label: string;
  tier: WebGpuTier;
  vramMB: number;
  sizeLabel: string;
  description: string;
}

export const CURATED_WEBGPU_MODELS: CuratedWebGpuModel[] = [
  // Compact / Mobile-safe (~1.6–2.3 GB VRAM)
  {
    id: "Qwen2.5-1.5B-Instruct-q4f16_1-MLC",
    label: "Qwen 2.5 1.5B",
    tier: "compact",
    vramMB: 1630,
    sizeLabel: "~1.6 GB VRAM",
    description: "Lightweight, fast multilingual English and Filipino study model.",
  },
  {
    id: "Qwen3.5-2B-q4f16_1-MLC",
    label: "Qwen 3.5 2B",
    tier: "compact",
    vramMB: 2245,
    sizeLabel: "~2.2 GB VRAM",
    description: "Next-gen compact model with sharper structured JSON and recall questions.",
  },
  {
    id: "Llama-3.2-3B-Instruct-q4f16_1-MLC",
    label: "Llama 3.2 3B",
    tier: "compact",
    vramMB: 2264,
    sizeLabel: "~2.3 GB VRAM",
    description: "Meta's compact 3B model for clean summaries on laptops and modern tablets.",
  },

  // Balanced Laptop (~3.4–3.9 GB VRAM)
  {
    id: "Qwen3.5-4B-q4f16_1-MLC",
    label: "Qwen 3.5 4B (Recommended)",
    tier: "balanced",
    vramMB: 3868,
    sizeLabel: "~3.9 GB VRAM",
    description: "Sweet spot for laptops: strong Filipino/English comprehension and accurate citations.",
  },
  {
    id: "Qwen3-4B-q4f16_1-MLC",
    label: "Qwen 3 4B",
    tier: "balanced",
    vramMB: 3432,
    sizeLabel: "~3.4 GB VRAM",
    description: "Reliable 4B reasoning model with lower VRAM footprint.",
  },
  {
    id: "Phi-3.5-mini-instruct-q4f16_1-MLC",
    label: "Phi 3.5 Mini 3.8B",
    tier: "balanced",
    vramMB: 3672,
    sizeLabel: "~3.7 GB VRAM",
    description: "Microsoft's dense academic STEM and logic specialist.",
  },

  // Powerhouse Desktop (~4.6–6.4 GB VRAM)
  {
    id: "Qwen3.5-9B-q4f16_1-MLC",
    label: "Qwen 3.5 9B (Flagship)",
    tier: "powerhouse",
    vramMB: 6433,
    sizeLabel: "~6.4 GB VRAM",
    description: "Strongest in-browser open-source model. Best on 16GB+ Apple Silicon or desktop GPUs.",
  },
  {
    id: "Qwen3-8B-q4f16_1-MLC",
    label: "Qwen 3 8B",
    tier: "powerhouse",
    vramMB: 5696,
    sizeLabel: "~5.7 GB VRAM",
    description: "Deep conceptual reasoning and crisp academic summaries offline.",
  },
  {
    id: "Llama-3.1-8B-Instruct-q4f16_1-MLC",
    label: "Llama 3.1 8B",
    tier: "powerhouse",
    vramMB: 5001,
    sizeLabel: "~5.0 GB VRAM",
    description: "Meta's flagship 8B open-weight model for clear study notes and rubrics.",
  },
  {
    id: "DeepSeek-R1-Distill-Qwen-7B-q4f16_1-MLC",
    label: "DeepSeek-R1 Qwen 7B",
    tier: "powerhouse",
    vramMB: 5107,
    sizeLabel: "~5.1 GB VRAM",
    description: "Distilled reasoning model tailored for math, science, and multi-step proofs.",
  },
  {
    id: "gemma-2-9b-it-q4f16_1-MLC",
    label: "Gemma 2 9B",
    tier: "powerhouse",
    vramMB: 6422,
    sizeLabel: "~6.4 GB VRAM",
    description: "Google's 9B open-weight model with clear, readable prose.",
  },
  {
    id: "Qwen2.5-7B-Instruct-q4f16_1-MLC",
    label: "Qwen 2.5 7B",
    tier: "powerhouse",
    vramMB: 5107,
    sizeLabel: "~5.1 GB VRAM",
    description: "Battle-tested 7B instruct model with reliable JSON formatting.",
  },
  {
    id: "Mistral-7B-Instruct-v0.3-q4f16_1-MLC",
    label: "Mistral 7B v0.3",
    tier: "powerhouse",
    vramMB: 4573,
    sizeLabel: "~4.6 GB VRAM",
    description: "Fast 7B workhorse with lower VRAM demand than 8B–9B models.",
  },
];

export const DEFAULT_WEBGPU_MODEL = "Qwen3.5-4B-q4f16_1-MLC";
export const DEFAULT_MOBILE_WEBGPU_MODEL = "Qwen2.5-1.5B-Instruct-q4f16_1-MLC";
export const DEFAULT_OLLAMA_URL = "http://localhost:11434";

export interface LocalAiConfig {
  engine: LocalAiEngine;
  webGpuModel: string;
  ollamaUrl: string;
  ollamaModel: string;
}

export interface LocalLoadProgress {
  progress: number; // 0 to 1
  text: string;
}

export interface DeviceWebGpuProfile {
  supported: boolean;
  isMobile: boolean;
  deviceMemoryGB: number | null;
  recommendedTier: WebGpuTier;
}

export function checkWebGpuSupport(): boolean {
  if (typeof navigator === "undefined") return false;
  return "gpu" in navigator && Boolean((navigator as Navigator & { gpu?: unknown }).gpu);
}

export function detectDeviceWebGpuProfile(): DeviceWebGpuProfile {
  const supported = checkWebGpuSupport();
  if (typeof navigator === "undefined" || typeof window === "undefined") {
    return {
      supported,
      isMobile: false,
      deviceMemoryGB: null,
      recommendedTier: "balanced",
    };
  }

  const ua = navigator.userAgent || "";
  const isMobile =
    /Android|iPhone|iPad|iPod|Mobile/i.test(ua) || window.innerWidth < 768;
  const memRaw = (navigator as Navigator & { deviceMemory?: number })
    .deviceMemory;
  const deviceMemoryGB =
    typeof memRaw === "number" && Number.isFinite(memRaw) ? memRaw : null;

  let recommendedTier: WebGpuTier = "balanced";
  if (isMobile || (deviceMemoryGB !== null && deviceMemoryGB <= 4)) {
    recommendedTier = "compact";
  } else if (deviceMemoryGB !== null && deviceMemoryGB >= 16) {
    recommendedTier = "powerhouse";
  }

  return {
    supported,
    isMobile,
    deviceMemoryGB,
    recommendedTier,
  };
}

export function isHighMemoryRiskForDevice(
  modelId: string,
  profile: DeviceWebGpuProfile
): boolean {
  const curated = CURATED_WEBGPU_MODELS.find((m) => m.id === modelId);
  const vram = curated?.vramMB ?? (/(7b|8b|9b|12b|14b)/i.test(modelId) ? 5000 : 2000);
  if (profile.isMobile && vram >= 3200) return true;
  if (profile.deviceMemoryGB !== null && profile.deviceMemoryGB <= 4 && vram >= 3200) {
    return true;
  }
  return false;
}

export interface WebLlmCatalogEntry {
  id: string;
  vramMB: number;
}

let cachedCatalog: WebLlmCatalogEntry[] | null = null;

/**
 * Lazy-loads the full installed @mlc-ai/web-llm prebuilt model catalog so power users
 * can search and run any compatible MLC open-source model.
 */
export async function loadAllPrebuiltWebGpuModels(): Promise<WebLlmCatalogEntry[]> {
  if (cachedCatalog) return cachedCatalog;
  const webllm = await import("@mlc-ai/web-llm");
  const list = (webllm.prebuiltAppConfig?.model_list ?? [])
    .filter((m) => Boolean(m.model_id))
    .map((m) => ({
      id: m.model_id,
      vramMB: Math.round(m.vram_required_MB ?? 0),
    }));
  cachedCatalog = list;
  return list;
}

/**
 * Fits large multi-chapter PDFs cleanly inside local 4B-9B context windows while
 * preserving evenly sampled numbered [s#] chunks so citations stay grounded.
 */
export function fitChunksToLocalContext(
  chunks: SourceChunk[],
  maxTotalChars: number = 10500
): SourceChunk[] {
  const totalChars = chunks.reduce((sum, c) => sum + c.text.length, 0);
  if (totalChars <= maxTotalChars) return chunks;

  // Evenly sample up to 14 representative chunks and cap each chunk cleanly
  const maxChunks = Math.min(chunks.length, 14);
  const selected: SourceChunk[] = [];
  if (chunks.length <= maxChunks) {
    selected.push(...chunks);
  } else {
    for (let i = 0; i < maxChunks; i++) {
      const idx = Math.min(
        chunks.length - 1,
        Math.round((i / (maxChunks - 1)) * (chunks.length - 1))
      );
      if (!selected.some((c) => c.id === chunks[idx].id)) {
        selected.push(chunks[idx]);
      }
    }
  }

  const perChunkCap = Math.max(
    420,
    Math.floor(maxTotalChars / Math.max(1, selected.length))
  );
  return selected.map((c) => ({
    ...c,
    text:
      c.text.length <= perChunkCap
        ? c.text
        : `${c.text.slice(0, perChunkCap).replace(/\s+\S*$/, "")}...`,
  }));
}

// Reuse loaded WebLLM engine instance across generation steps
let cachedEngine: MLCEngine | null = null;
let cachedEngineModelId: string | null = null;

async function getOrLoadWebGpuEngine(
  modelId: string,
  onProgress?: (p: LocalLoadProgress) => void
): Promise<MLCEngine> {
  if (cachedEngine && cachedEngineModelId === modelId) {
    return cachedEngine;
  }

  if (cachedEngine) {
    try {
      await cachedEngine.unload();
    } catch {
      // Ignore cleanup warning
    }
    cachedEngine = null;
    cachedEngineModelId = null;
  }

  const webllm = await import("@mlc-ai/web-llm");
  const engine = await webllm.CreateMLCEngine(modelId, {
    initProgressCallback: (report) => {
      onProgress?.({
        progress: typeof report.progress === "number" ? report.progress : 0,
        text: report.text || "Loading local open-source model...",
      });
    },
  });

  cachedEngine = engine;
  cachedEngineModelId = modelId;
  return engine;
}

/**
 * Discovers installed models on a local Ollama (or LM Studio OpenAI-compatible) endpoint.
 */
export async function discoverOllamaModels(
  rawBaseUrl: string
): Promise<string[]> {
  const base = rawBaseUrl.trim().replace(/\/+$/, "") || DEFAULT_OLLAMA_URL;

  try {
    const res = await fetch(`${base}/api/tags`, { method: "GET" });
    if (res.ok) {
      const data = (await res.json()) as {
        models?: Array<{ name?: string; model?: string }>;
      };
      const names = (data.models ?? [])
        .map((m) => m.name || m.model || "")
        .filter(Boolean);
      if (names.length > 0) return names;
    }
  } catch {
    // Fall through to OpenAI-compatible /v1/models (LM Studio / llama.cpp)
  }

  try {
    const res = await fetch(`${base}/v1/models`, { method: "GET" });
    if (res.ok) {
      const data = (await res.json()) as { data?: Array<{ id?: string }> };
      const names = (data.data ?? []).map((m) => m.id || "").filter(Boolean);
      if (names.length > 0) return names;
    }
  } catch {
    // Unreachable
  }

  throw new Error(
    `Could not connect to ${base}. Make sure Ollama or LM Studio is running with CORS allowed for this site (e.g. OLLAMA_ORIGINS="*").`
  );
}

async function runOllamaJson(params: {
  baseUrl: string;
  model: string;
  system: string;
  prompt: string;
  jsonHint: string;
}): Promise<unknown> {
  const base = params.baseUrl.trim().replace(/\/+$/, "") || DEFAULT_OLLAMA_URL;
  const noThinkPrefix = /qwen3/i.test(params.model) ? "/no_think\n" : "";
  const userContent = [
    `${noThinkPrefix}${params.prompt}`,
    "",
    "Return ONLY valid raw JSON (no markdown code fences or prose) matching this exact shape:",
    params.jsonHint,
  ].join("\n");

  const res = await fetch(`${base}/v1/chat/completions`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      model: params.model,
      temperature: 0.2,
      response_format: { type: "json_object" },
      messages: [
        { role: "system", content: params.system },
        { role: "user", content: userContent },
      ],
    }),
  });

  if (!res.ok) {
    const text = await res.text().catch(() => "");
    throw new Error(
      `Local server (${base}) returned ${res.status}${text ? `: ${text.slice(0, 140)}` : ""}`
    );
  }

  const data = (await res.json()) as {
    choices?: Array<{ message?: { content?: string } }>;
  };
  const content = data.choices?.[0]?.message?.content ?? "";
  return extractJsonBlock(content);
}

async function runWebGpuJson(params: {
  modelId: string;
  system: string;
  prompt: string;
  jsonHint: string;
  onProgress?: (p: LocalLoadProgress) => void;
}): Promise<unknown> {
  const engine = await getOrLoadWebGpuEngine(params.modelId, params.onProgress);
  const noThinkPrefix = /qwen3/i.test(params.modelId) ? "/no_think\n" : "";
  const userContent = [
    `${noThinkPrefix}${params.prompt}`,
    "",
    "Return ONLY valid raw JSON (no markdown fences, no prose) matching this exact structure:",
    params.jsonHint,
  ].join("\n");

  const isReasoningDistill = /deepseek-r1/i.test(params.modelId);
  const completion = await engine.chat.completions.create({
    temperature: 0.2,
    ...(isReasoningDistill ? {} : { response_format: { type: "json_object" } }),
    messages: [
      { role: "system", content: params.system },
      { role: "user", content: userContent },
    ],
  });

  const content = completion.choices?.[0]?.message?.content ?? "";
  return extractJsonBlock(content);
}

/* ---------- Smart Extractive Fallback (Zero downloads, works on all phones) ---------- */

function splitSentences(text: string): string[] {
  return text
    .replace(/\s+/g, " ")
    .split(/(?<=[.!?])\s+/)
    .map((s) => s.trim())
    .filter((s) => s.length >= 24);
}

function truncateText(text: string, maxLen: number): string {
  if (text.length <= maxLen) return text;
  const cut = text.slice(0, maxLen).replace(/\s+\S*$/, "").trim();
  return `${cut}...`;
}

function extractTermDefinitions(
  chunks: SourceChunk[]
): Array<{ term: string; definition: string; sourceIds: string[] }> {
  const found: Array<{ term: string; definition: string; sourceIds: string[] }> = [];
  const seenTerms = new Set<string>();

  const patterns = [
    /^([A-Z][A-Za-z0-9\s/-]{2,42}?)\s+(?:is|are|refers to|means|ay|tumutukoy sa|nangangahulugang)\s+(.{20,220}[.!?]?)$/,
    /^([A-Z][A-Za-z0-9\s/-]{2,36}?):\s+(.{20,220})$/,
  ];

  for (const chunk of chunks) {
    for (const sentence of splitSentences(chunk.text)) {
      for (const regex of patterns) {
        const match = sentence.match(regex);
        if (match) {
          const term = match[1].trim();
          const key = term.toLowerCase();
          if (
            term.split(/\s+/).length <= 5 &&
            !seenTerms.has(key) &&
            !/^(the|this|that|these|those|it|when|if|sa|ang|mga|kung|nang)\b/i.test(term)
          ) {
            seenTerms.add(key);
            found.push({
              term,
              definition: match[2].replace(/\s+/g, " ").trim(),
              sourceIds: [chunk.id],
            });
          }
          break;
        }
      }
      if (found.length >= 6) break;
    }
    if (found.length >= 6) break;
  }

  if (found.length < 3) {
    for (const chunk of chunks) {
      if (found.length >= 5) break;
      const term = chunk.heading?.trim();
      if (!term || seenTerms.has(term.toLowerCase())) continue;
      const firstSentence =
        splitSentences(chunk.text)[0] ?? truncateText(chunk.text, 170);
      seenTerms.add(term.toLowerCase());
      found.push({
        term,
        definition: firstSentence.replace(/\s+/g, " ").trim(),
        sourceIds: [chunk.id],
      });
    }
  }

  return found;
}

export function buildExtractiveSummary(
  chunks: SourceChunk[],
  language: LanguageCode,
  title?: string
): LessonSummary {
  const leadSentences: string[] = [];
  for (const chunk of chunks.slice(0, 3)) {
    const first = splitSentences(chunk.text)[0];
    if (first) leadSentences.push(first);
  }

  const tldr =
    leadSentences.length > 0
      ? truncateText(leadSentences.slice(0, 2).join(" "), 360)
      : truncateText(chunks[0]?.text ?? title ?? "", 320);

  const groupCount = Math.min(4, Math.max(1, Math.ceil(chunks.length / 2)));
  const perGroup = Math.ceil(chunks.length / groupCount);
  const sections: LessonSummary["sections"] = [];

  for (let g = 0; g < groupCount; g++) {
    const slice = chunks.slice(g * perGroup, (g + 1) * perGroup);
    if (slice.length === 0) continue;

    const sectionTitle =
      slice[0].heading ??
      (language === "fil" ? `Bahagi ${g + 1}` : `Core Notes (Part ${g + 1})`);

    const bullets: Array<{ text: string; sourceIds: string[] }> = [];
    for (const chunk of slice) {
      const sentences = splitSentences(chunk.text);
      const chosen = sentences.slice(0, slice.length === 1 ? 3 : 2);
      if (chosen.length === 0) {
        bullets.push({
          text: truncateText(chunk.text, 220),
          sourceIds: [chunk.id],
        });
      } else {
        for (const s of chosen) {
          bullets.push({
            text: truncateText(s, 230),
            sourceIds: [chunk.id],
          });
        }
      }
    }

    sections.push({ title: sectionTitle, bullets: bullets.slice(0, 5) });
  }

  const definitions = extractTermDefinitions(chunks);
  const examTakeaways: LessonSummary["examTakeaways"] = [];
  const step = Math.max(1, Math.floor(chunks.length / 4));
  for (let i = 0; i < chunks.length && examTakeaways.length < 4; i += step) {
    const chunk = chunks[i];
    const sentences = splitSentences(chunk.text);
    const salient =
      sentences.find((s) =>
        /\b(because|therefore|causes|results|produces|requires|difference|however|dahil|kaya|nagbubunga|mahalaga|pangunahing)\b/i.test(
          s
        )
      ) ?? sentences[sentences.length - 1] ?? chunk.text;

    examTakeaways.push({
      point: truncateText(salient.replace(/\s+/g, " ").trim(), 220),
      sourceIds: [chunk.id],
    });
  }

  return { tldr, sections, definitions, examTakeaways };
}

export function buildExtractiveFlashcards(
  chunks: SourceChunk[],
  language: LanguageCode
): Array<{ front: string; back: string; sourceIds: string[] }> {
  const cards: Array<{ front: string; back: string; sourceIds: string[] }> = [];
  const definitions = extractTermDefinitions(chunks);

  for (const def of definitions) {
    cards.push({
      front:
        language === "fil"
          ? `Ano ang ibig sabihin o papel ng "${def.term}" ayon sa babasahin?`
          : `What is "${def.term}" and why does it matter in this reading?`,
      back: def.definition,
      sourceIds: def.sourceIds,
    });
  }

  for (const chunk of chunks) {
    if (cards.length >= 12) break;
    const sentences = splitSentences(chunk.text);
    const topic =
      chunk.heading ??
      (language === "fil" ? `Seksyon ${chunk.id}` : `Section ${chunk.id}`);
    const primaryAnswer =
      sentences.slice(0, 2).join(" ") || truncateText(chunk.text, 240);
    cards.push({
      front:
        language === "fil"
          ? `Ano ang pangunahing paliwanag sa paksang "${topic}"?`
          : `Explain the core idea covered in "${topic}".`,
      back: truncateText(primaryAnswer.replace(/\s+/g, " ").trim(), 260),
      sourceIds: [chunk.id],
    });
  }

  return cards.slice(0, 12);
}

export function buildExtractiveQuiz(
  chunks: SourceChunk[],
  language: LanguageCode,
  lessonId: string
): QuizQuestion[] {
  const questions: QuizQuestion[] = [];
  const statements = chunks.map((chunk) => ({
    chunk,
    topic:
      chunk.heading ??
      (language === "fil"
        ? `Bahagi ${chunk.index + 1}`
        : `Section ${chunk.index + 1}`),
    sentence: truncateText(splitSentences(chunk.text)[0] ?? chunk.text, 150),
  }));

  if (statements.length >= 2) {
    const mcqTarget = Math.min(4, statements.length);
    for (let i = 0; i < mcqTarget; i++) {
      const target = statements[i];
      const distractors = statements
        .filter((_, idx) => idx !== i)
        .map((s) => s.sentence)
        .slice(0, 3);
      while (distractors.length < 3) {
        distractors.push(
          language === "fil"
            ? "Hindi ito binanggit sa ibinigay na babasahin."
            : "This claim is not stated anywhere in the source notes."
        );
      }
      const correctIndex = i % 4;
      const options = [...distractors];
      options.splice(correctIndex, 0, target.sentence);

      questions.push({
        id: `${lessonId}-mcq-${i + 1}`,
        lessonId,
        type: "mcq",
        prompt:
          language === "fil"
            ? `Aling pahayag ang pinakawastong naglalarawan sa "${target.topic}" ayon sa teksto?`
            : `Which statement accurately reflects "${target.topic}" based on your notes?`,
        options: options.slice(0, 4),
        correctOptionIndex: correctIndex,
        explanation: target.sentence,
        sourceIds: [target.chunk.id],
      });
    }
  }

  chunks.slice(0, Math.min(3, chunks.length)).forEach((chunk, idx) => {
    const sentences = splitSentences(chunk.text);
    const topic =
      chunk.heading ??
      (language === "fil" ? `seksyon ${chunk.id}` : `section ${chunk.id}`);
    const rubricPoints = (
      sentences.length >= 2 ? sentences.slice(0, 3) : [chunk.text]
    ).map((s) => truncateText(s.replace(/\s+/g, " ").trim(), 140));

    questions.push({
      id: `${lessonId}-sa-${idx + 1}`,
      lessonId,
      type: "short_answer",
      prompt:
        language === "fil"
          ? `Ipaliwanag sa sariling salita ang mahahalagang punto tungkol sa "${topic}".`
          : `In your own words, explain the main ideas covered in "${topic}".`,
      modelAnswer: truncateText(
        (sentences.slice(0, 3).join(" ") || chunk.text).replace(/\s+/g, " ").trim(),
        380
      ),
      rubricPoints,
      explanation:
        language === "fil"
          ? `Batay sa ${chunk.id}, tiyaking nabanggit ang mga pangunahing punto ng seksyong ito.`
          : `Grounded in ${chunk.id}. Cover the main ideas listed in the rubric points.`,
      sourceIds: [chunk.id],
    });
  });

  return questions;
}

/* ---------- High-Level Hybrid Local Orchestrators (with Retry + Context Fit) ---------- */

async function runLocalNeuralJson(params: {
  config: LocalAiConfig;
  system: string;
  prompt: string;
  jsonHint: string;
  onProgress?: (p: LocalLoadProgress) => void;
}): Promise<unknown | null> {
  if (params.config.engine === "ollama" && params.config.ollamaModel.trim()) {
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        return await runOllamaJson({
          baseUrl: params.config.ollamaUrl,
          model: params.config.ollamaModel,
          system: params.system,
          prompt:
            attempt === 0
              ? params.prompt
              : `${params.prompt}\n\nPrevious output had invalid JSON. Output strictly valid JSON only.`,
          jsonHint: params.jsonHint,
        });
      } catch {
        // Retry once
      }
    }
    return null;
  }

  if (params.config.engine === "webgpu" && checkWebGpuSupport()) {
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        return await runWebGpuJson({
          modelId: params.config.webGpuModel || DEFAULT_WEBGPU_MODEL,
          system: params.system,
          prompt:
            attempt === 0
              ? params.prompt
              : `${params.prompt}\n\nPrevious output had invalid JSON. Output strictly valid JSON only.`,
          jsonHint: params.jsonHint,
          onProgress: params.onProgress,
        });
      } catch {
        // Retry once
      }
    }
    return null;
  }

  return null;
}

export async function generateLocalSummary(
  chunks: SourceChunk[],
  language: LanguageCode,
  title: string | undefined,
  config: LocalAiConfig,
  onProgress?: (p: LocalLoadProgress) => void
): Promise<LessonSummary> {
  const validIds = new Set(chunks.map((c) => c.id));
  const fallbackId = chunks[0]?.id ?? "s1";

  if (config.engine !== "extractive") {
    try {
      const fitted = fitChunksToLocalContext(chunks);
      const { system, prompt } = buildSummaryPrompt(fitted, language, title);
      const raw = await runLocalNeuralJson({
        config,
        system,
        prompt,
        jsonHint:
          '{"tldr":"string","sections":[{"title":"string","bullets":[{"text":"string","sourceIds":["s1"]}]}],"definitions":[{"term":"string","definition":"string","sourceIds":["s1"]}],"examTakeaways":[{"point":"string","sourceIds":["s1"]}]}',
        onProgress,
      });
      if (raw) {
        const parsed = lessonSummarySchema.parse(raw);
        return {
          tldr: parsed.tldr.trim(),
          sections: parsed.sections.map((sec) => ({
            title: sec.title.trim(),
            bullets: sec.bullets.map((b) => ({
              text: b.text.trim(),
              sourceIds: sanitizeSourceIds(b.sourceIds, validIds, fallbackId),
            })),
          })),
          definitions: parsed.definitions.map((d) => ({
            term: d.term.trim(),
            definition: d.definition.trim(),
            sourceIds: sanitizeSourceIds(d.sourceIds, validIds, fallbackId),
          })),
          examTakeaways: parsed.examTakeaways.map((t) => ({
            point: t.point.trim(),
            sourceIds: sanitizeSourceIds(t.sourceIds, validIds, fallbackId),
          })),
        };
      }
    } catch {
      // Fall back cleanly to extractive if local model yields invalid schema
    }
  }

  return buildExtractiveSummary(chunks, language, title);
}

export async function generateLocalFlashcards(
  chunks: SourceChunk[],
  language: LanguageCode,
  title: string | undefined,
  config: LocalAiConfig,
  onProgress?: (p: LocalLoadProgress) => void
): Promise<Array<{ front: string; back: string; sourceIds: string[] }>> {
  const validIds = new Set(chunks.map((c) => c.id));
  const fallbackId = chunks[0]?.id ?? "s1";

  if (config.engine !== "extractive") {
    try {
      const fitted = fitChunksToLocalContext(chunks);
      const { system, prompt } = buildFlashcardsPrompt(fitted, language, title);
      const raw = await runLocalNeuralJson({
        config,
        system,
        prompt,
        jsonHint:
          '{"cards":[{"front":"string","back":"string","sourceIds":["s1"]}]}',
        onProgress,
      });
      if (raw) {
        const parsed = flashcardsResponseSchema.parse(raw);
        return parsed.cards.map((c) => ({
          front: c.front.trim(),
          back: c.back.trim(),
          sourceIds: sanitizeSourceIds(c.sourceIds, validIds, fallbackId),
        }));
      }
    } catch {
      // Clean fallback
    }
  }

  return buildExtractiveFlashcards(chunks, language);
}

export async function generateLocalQuiz(
  chunks: SourceChunk[],
  language: LanguageCode,
  lessonId: string,
  title: string | undefined,
  config: LocalAiConfig,
  onProgress?: (p: LocalLoadProgress) => void
): Promise<QuizQuestion[]> {
  const validIds = new Set(chunks.map((c) => c.id));
  const fallbackId = chunks[0]?.id ?? "s1";

  if (config.engine !== "extractive") {
    try {
      const fitted = fitChunksToLocalContext(chunks);
      const { system, prompt } = buildQuizPrompt(fitted, language, title);
      const raw = await runLocalNeuralJson({
        config,
        system,
        prompt,
        jsonHint:
          '{"mcq":[{"prompt":"string","options":["a","b","c","d"],"correctOptionIndex":0,"explanation":"string","sourceIds":["s1"]}],"shortAnswer":[{"prompt":"string","modelAnswer":"string","rubricPoints":["pt1","pt2"],"explanation":"string","sourceIds":["s1"]}]}',
        onProgress,
      });
      if (raw) {
        const parsed = quizResponseSchema.parse(raw);
        const mcqs: QuizQuestion[] = parsed.mcq.map((item, idx) => ({
          id: `${lessonId}-mcq-${idx + 1}`,
          lessonId,
          type: "mcq",
          prompt: item.prompt.trim(),
          options: item.options.map((o) => o.trim()),
          correctOptionIndex: item.correctOptionIndex,
          explanation: item.explanation.trim(),
          sourceIds: sanitizeSourceIds(item.sourceIds, validIds, fallbackId),
        }));
        const shortAnswers: QuizQuestion[] = parsed.shortAnswer.map(
          (item, idx) => ({
            id: `${lessonId}-sa-${idx + 1}`,
            lessonId,
            type: "short_answer",
            prompt: item.prompt.trim(),
            modelAnswer: item.modelAnswer.trim(),
            rubricPoints: item.rubricPoints.map((r) => r.trim()),
            explanation: item.explanation.trim(),
            sourceIds: sanitizeSourceIds(item.sourceIds, validIds, fallbackId),
          })
        );
        return [...mcqs, ...shortAnswers];
      }
    } catch {
      // Clean fallback
    }
  }

  return buildExtractiveQuiz(chunks, language, lessonId);
}

export async function gradeLocalShortAnswer(params: {
  questionPrompt: string;
  modelAnswer: string;
  rubricPoints: string[];
  studentAnswer: string;
  language: LanguageCode;
  supportingChunks?: SourceChunk[];
  config: LocalAiConfig;
}): Promise<GradeResult> {
  if (params.config.engine !== "extractive") {
    try {
      const { system, prompt } = buildGradePrompt(params);
      const raw = await runLocalNeuralJson({
        config: params.config,
        system,
        prompt,
        jsonHint:
          '{"score":85,"matchedPoints":["pt1"],"missedPoints":["pt2"],"feedback":"string"}',
      });
      if (raw) {
        const parsed = gradeResponseSchema.parse(raw);
        return {
          score: Math.max(0, Math.min(100, Math.round(parsed.score))),
          matchedPoints: parsed.matchedPoints,
          missedPoints: parsed.missedPoints,
          feedback: parsed.feedback.trim(),
          gradedBy: "ai",
        };
      }
    } catch {
      // Fall back to deterministic rubric grader
    }
  }

  return gradeShortAnswerLocally({
    rubricPoints: params.rubricPoints,
    studentAnswer: params.studentAnswer,
    language: params.language,
  });
}
