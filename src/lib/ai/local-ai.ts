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

export interface CuratedWebGpuModel {
  id: string;
  label: string;
  sizeLabel: string;
  description: string;
}

export const CURATED_WEBGPU_MODELS: CuratedWebGpuModel[] = [
  {
    id: "Qwen2.5-1.5B-Instruct-q4f16_1-MLC",
    label: "Qwen 2.5 1.5B (Recommended)",
    sizeLabel: "~1.0 GB",
    description: "Strong multilingual English and Filipino reasoning, cached locally in browser.",
  },
  {
    id: "Llama-3.2-1B-Instruct-q4f16_1-MLC",
    label: "Llama 3.2 1B (Fast)",
    sizeLabel: "~0.7 GB",
    description: "Lightest download for quick summaries and flashcards.",
  },
  {
    id: "Qwen2.5-3B-Instruct-q4f16_1-MLC",
    label: "Qwen 2.5 3B (Higher quality)",
    sizeLabel: "~2.0 GB",
    description: "Richer conceptual flashcards and rubrics on desktops with 8GB+ RAM.",
  },
];

export const DEFAULT_WEBGPU_MODEL = CURATED_WEBGPU_MODELS[0].id;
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

export function checkWebGpuSupport(): boolean {
  if (typeof navigator === "undefined") return false;
  return "gpu" in navigator && Boolean((navigator as Navigator & { gpu?: unknown }).gpu);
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
        text: report.text || "Loading local model...",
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

  // Try native Ollama /api/tags first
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
  const userContent = [
    params.prompt,
    "",
    "Return ONLY valid raw JSON (no markdown code fences or prose) matching this exact shape:",
    params.jsonHint,
  ].join("\n");

  // OpenAI-compatible endpoint supported by both Ollama >=0.1.24 and LM Studio
  const res = await fetch(`${base}/v1/chat/completions`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      model: params.model,
      temperature: 0.25,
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
  const userContent = [
    params.prompt,
    "",
    "Return ONLY valid raw JSON (no markdown fences, no prose) matching this exact structure:",
    params.jsonHint,
  ].join("\n");

  const completion = await engine.chat.completions.create({
    temperature: 0.25,
    response_format: { type: "json_object" },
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

/* ---------- High-Level Hybrid Local Orchestrators ---------- */

async function runLocalNeuralJson(params: {
  config: LocalAiConfig;
  system: string;
  prompt: string;
  jsonHint: string;
  onProgress?: (p: LocalLoadProgress) => void;
}): Promise<unknown | null> {
  if (params.config.engine === "ollama" && params.config.ollamaModel.trim()) {
    return runOllamaJson({
      baseUrl: params.config.ollamaUrl,
      model: params.config.ollamaModel,
      system: params.system,
      prompt: params.prompt,
      jsonHint: params.jsonHint,
    });
  }

  if (params.config.engine === "webgpu" && checkWebGpuSupport()) {
    return runWebGpuJson({
      modelId: params.config.webGpuModel || DEFAULT_WEBGPU_MODEL,
      system: params.system,
      prompt: params.prompt,
      jsonHint: params.jsonHint,
      onProgress: params.onProgress,
    });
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
      const { system, prompt } = buildSummaryPrompt(chunks, language, title);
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
      // Fall back cleanly to extractive if small local model yields invalid schema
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
      const { system, prompt } = buildFlashcardsPrompt(chunks, language, title);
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
      const { system, prompt } = buildQuizPrompt(chunks, language, title);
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
