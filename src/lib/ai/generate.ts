import { generateText, Output } from "ai";
import { getStudyModel, isAiProviderConfigured } from "./provider";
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
import type {
  GradeResult,
  LanguageCode,
  LessonSummary,
  QuizQuestion,
  SourceChunk,
} from "@/lib/db/types";

export class AiConfigurationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "AiConfigurationError";
  }
}

function assertAiConfigured(): void {
  if (!isAiProviderConfigured()) {
    throw new AiConfigurationError(
      "GOOGLE_GENERATIVE_AI_API_KEY is not configured on this server. Add your Gemini API key in .env.local to generate live lessons, or explore the zero-cost sample lessons."
    );
  }
}

/**
 * Strips any hallucinated chunk IDs not present in rawChunks,
 * guaranteeing every citation resolves to a real passage.
 */
export function sanitizeSourceIds(
  sourceIds: string[],
  validIds: Set<string>,
  fallbackId: string
): string[] {
  const unique: string[] = [];
  for (const raw of sourceIds) {
    const normalized = raw.replace(/^\[|\]$/g, "").trim();
    if (validIds.has(normalized) && !unique.includes(normalized)) {
      unique.push(normalized);
    }
  }
  return unique.length > 0 ? unique : [fallbackId];
}

export async function generateLessonSummary(
  chunks: SourceChunk[],
  language: LanguageCode,
  title?: string
): Promise<LessonSummary> {
  assertAiConfigured();
  const validIds = new Set(chunks.map((c) => c.id));
  const fallbackId = chunks[0]?.id ?? "s1";
  const { system, prompt } = buildSummaryPrompt(chunks, language, title);

  const { output } = await generateText({
    model: getStudyModel(),
    output: Output.object({ schema: lessonSummarySchema }),
    system,
    prompt,
    temperature: 0.25,
  });

  if (!output) {
    throw new Error("The AI model returned an empty summary payload.");
  }

  return {
    tldr: output.tldr.trim(),
    sections: output.sections.map((section) => ({
      title: section.title.trim(),
      bullets: section.bullets.map((b) => ({
        text: b.text.trim(),
        sourceIds: sanitizeSourceIds(b.sourceIds, validIds, fallbackId),
      })),
    })),
    definitions: output.definitions.map((d) => ({
      term: d.term.trim(),
      definition: d.definition.trim(),
      sourceIds: sanitizeSourceIds(d.sourceIds, validIds, fallbackId),
    })),
    examTakeaways: output.examTakeaways.map((t) => ({
      point: t.point.trim(),
      sourceIds: sanitizeSourceIds(t.sourceIds, validIds, fallbackId),
    })),
  };
}

export async function generateLessonFlashcards(
  chunks: SourceChunk[],
  language: LanguageCode,
  title?: string
): Promise<Array<{ front: string; back: string; sourceIds: string[] }>> {
  assertAiConfigured();
  const validIds = new Set(chunks.map((c) => c.id));
  const fallbackId = chunks[0]?.id ?? "s1";
  const { system, prompt } = buildFlashcardsPrompt(chunks, language, title);

  const { output } = await generateText({
    model: getStudyModel(),
    output: Output.object({ schema: flashcardsResponseSchema }),
    system,
    prompt,
    temperature: 0.3,
  });

  if (!output) {
    throw new Error("The AI model returned an empty flashcards payload.");
  }

  return output.cards.map((card) => ({
    front: card.front.trim(),
    back: card.back.trim(),
    sourceIds: sanitizeSourceIds(card.sourceIds, validIds, fallbackId),
  }));
}

export async function generateLessonQuiz(
  chunks: SourceChunk[],
  language: LanguageCode,
  lessonId: string,
  title?: string
): Promise<QuizQuestion[]> {
  assertAiConfigured();
  const validIds = new Set(chunks.map((c) => c.id));
  const fallbackId = chunks[0]?.id ?? "s1";
  const { system, prompt } = buildQuizPrompt(chunks, language, title);

  const { output } = await generateText({
    model: getStudyModel(),
    output: Output.object({ schema: quizResponseSchema }),
    system,
    prompt,
    temperature: 0.3,
  });

  if (!output) {
    throw new Error("The AI model returned an empty quiz payload.");
  }

  const mcqs: QuizQuestion[] = output.mcq.map((item, idx) => ({
    id: `${lessonId}-mcq-${idx + 1}`,
    lessonId,
    type: "mcq",
    prompt: item.prompt.trim(),
    options: item.options.map((o) => o.trim()),
    correctOptionIndex: item.correctOptionIndex,
    explanation: item.explanation.trim(),
    sourceIds: sanitizeSourceIds(item.sourceIds, validIds, fallbackId),
  }));

  const shortAnswers: QuizQuestion[] = output.shortAnswer.map((item, idx) => ({
    id: `${lessonId}-sa-${idx + 1}`,
    lessonId,
    type: "short_answer",
    prompt: item.prompt.trim(),
    modelAnswer: item.modelAnswer.trim(),
    rubricPoints: item.rubricPoints.map((r) => r.trim()),
    explanation: item.explanation.trim(),
    sourceIds: sanitizeSourceIds(item.sourceIds, validIds, fallbackId),
  }));

  return [...mcqs, ...shortAnswers];
}

const STOP_WORDS = new Set([
  "the", "and", "for", "that", "this", "with", "from", "into", "their", "which",
  "where", "when", "what", "while", "through", "about", "because", "there", "these",
  "those", "being", "have", "been", "were", "does", "done", "also", "more", "than",
  "such", "only", "back", "into", "over", "each", "they", "them", "then", "will",
  "ang", "mga", "nang", "kung", "dahil", "upang", "bilang", "hindi", "para", "mula",
  "ito", "iyan", "iyon", "nila", "niya", "siya", "sila", "kami", "tayo", "kayo",
  "isang", "nito", "naman", "kaya", "habang", "bago", "matapos", "saan", "alin",
]);

function extractKeyTokens(text: string): string[] {
  return text
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9+\s]/g, " ")
    .split(/\s+/)
    .filter((tok) => tok.length >= 3 && !STOP_WORDS.has(tok));
}

/**
 * Deterministic zero-API-cost rubric evaluator used for sample demo lessons
 * and offline/no-key graceful fallback.
 */
export function gradeShortAnswerLocally(params: {
  rubricPoints: string[];
  studentAnswer: string;
  language: LanguageCode;
}): GradeResult {
  const answerTokens = new Set(extractKeyTokens(params.studentAnswer));
  const answerNorm = params.studentAnswer.toLowerCase();

  const matchedPoints: string[] = [];
  const missedPoints: string[] = [];

  for (const point of params.rubricPoints) {
    const pointTokens = Array.from(new Set(extractKeyTokens(point)));
    if (pointTokens.length === 0) {
      matchedPoints.push(point);
      continue;
    }

    let hits = 0;
    for (const tok of pointTokens) {
      if (answerTokens.has(tok)) {
        hits += 1;
      } else if (tok.length >= 5 && answerNorm.includes(tok.slice(0, tok.length - 1))) {
        hits += 0.85;
      }
    }

    const ratio = hits / pointTokens.length;
    const minNeeded = pointTokens.length <= 4 ? 0.35 : 0.28;
    if (ratio >= minNeeded && hits >= 1.5) {
      matchedPoints.push(point);
    } else {
      missedPoints.push(point);
    }
  }

  const total = Math.max(1, params.rubricPoints.length);
  const score = Math.round((matchedPoints.length / total) * 100);

  let feedback: string;
  if (params.language === "fil") {
    if (score === 100) {
      feedback =
        "Mahusay! Nasaklaw ng iyong paliwanag ang lahat ng pangunahing punto sa rubric.";
    } else if (score >= 60) {
      feedback =
        "Magandang simula! Nakuha mo ang ilan sa mga susing punto — idagdag ang mga kulang na bahagi sa ibaba para sa buong marka.";
    } else {
      feedback =
        "Balikan ang pinagmulang talata at isama ang mga kulang na susing punto upang mas mapatatag ang iyong sagot.";
    }
  } else {
    if (score === 100) {
      feedback =
        "Strong explanation — you covered every key concept on the rubric clearly.";
    } else if (score >= 60) {
      feedback =
        "Solid progress! You hit core ideas from the rubric — incorporate the missed points below to tighten your answer.";
    } else {
      feedback =
        "Good attempt. Review the linked source passages and weave the missed rubric points into your next revision.";
    }
  }

  return {
    score,
    matchedPoints,
    missedPoints,
    feedback,
    gradedBy: "local_rubric",
  };
}

export async function gradeShortAnswer(params: {
  questionPrompt: string;
  modelAnswer: string;
  rubricPoints: string[];
  studentAnswer: string;
  language: LanguageCode;
  isSample?: boolean;
  supportingChunks?: SourceChunk[];
}): Promise<GradeResult> {
  // Always keep sample lessons at 0 API cost, and gracefully fall back if no API key is set
  if (params.isSample || !isAiProviderConfigured()) {
    return gradeShortAnswerLocally({
      rubricPoints: params.rubricPoints,
      studentAnswer: params.studentAnswer,
      language: params.language,
    });
  }

  const { system, prompt } = buildGradePrompt(params);
  const { output } = await generateText({
    model: getStudyModel(),
    output: Output.object({ schema: gradeResponseSchema }),
    system,
    prompt,
    temperature: 0.15,
  });

  if (!output) {
    return gradeShortAnswerLocally({
      rubricPoints: params.rubricPoints,
      studentAnswer: params.studentAnswer,
      language: params.language,
    });
  }

  return {
    score: Math.max(0, Math.min(100, Math.round(output.score))),
    matchedPoints: output.matchedPoints,
    missedPoints: output.missedPoints,
    feedback: output.feedback.trim(),
    gradedBy: "ai",
  };
}
