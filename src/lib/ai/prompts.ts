import type { LanguageCode, SourceChunk } from "@/lib/db/types";

export const PROMPT_VERSION = "v1.0.0";

export function formatChunksForPrompt(chunks: SourceChunk[]): string {
  return chunks
    .map((chunk) => {
      const headingPart = chunk.heading ? ` (${chunk.heading})` : "";
      return `[${chunk.id}]${headingPart} ${chunk.text}`;
    })
    .join("\n\n");
}

function getLanguageDirective(language: LanguageCode): string {
  if (language === "fil") {
    return [
      "STRICT OUTPUT LANGUAGE: Filipino (Wikang Filipino) ONLY.",
      "- Write all summaries, headings, explanations, definitions, flashcard fronts/backs, quiz prompts, options, rubrics, and feedback in clear, natural academic Filipino.",
      "- Do NOT use Taglish or casual English-Filipino code-switching.",
      "- Preserve standard scientific, mathematical, or proper technical terms only when commonly untranslated in Philippine academic texts (e.g., ATP, DNA, acetyl-CoA).",
    ].join("\n");
  }

  return [
    "STRICT OUTPUT LANGUAGE: English ONLY.",
    "- Write all summaries, headings, explanations, definitions, flashcard fronts/backs, quiz prompts, options, rubrics, and feedback strictly in clear, concise academic English.",
  ].join("\n");
}

const GROUNDING_DIRECTIVE = [
  "STRICT GROUNDING & CITATION RULES:",
  "- Use ONLY facts supported by the numbered source chunks ([s1], [s2], ...).",
  "- Do NOT invent outside facts, dates, formulas, or examples not present in the source.",
  "- Every bullet, definition, exam takeaway, flashcard, and quiz item MUST cite one or more valid chunk IDs from the provided source (e.g. [\"s1\", \"s3\"]).",
].join("\n");

export function buildSummaryPrompt(
  chunks: SourceChunk[],
  language: LanguageCode,
  title?: string
): { system: string; prompt: string } {
  return {
    system: [
      `You are Aralin's academic study architect (prompt ${PROMPT_VERSION}).`,
      "Your goal is to distill study material into a crisp, exam-ready, citation-linked study guide.",
      getLanguageDirective(language),
      GROUNDING_DIRECTIVE,
    ].join("\n\n"),
    prompt: [
      title ? `Lesson Title: ${title}` : "",
      "Create a structured summary with:",
      "1. tldr: A tight 2-3 sentence synthesis of the core theme.",
      "2. sections: 2 to 5 logically grouped sections, each with 2 to 4 sharp, non-redundant bullets citing exact sourceIds.",
      "3. definitions: 3 to 8 high-value terms/concepts with clear definitions and sourceIds.",
      "4. examTakeaways: 3 to 5 common exam distinctions, high-yield mechanisms, or pitfalls with sourceIds.",
      "",
      "SOURCE CHUNKS:",
      formatChunksForPrompt(chunks),
    ]
      .filter(Boolean)
      .join("\n"),
  };
}

export function buildFlashcardsPrompt(
  chunks: SourceChunk[],
  language: LanguageCode,
  title?: string
): { system: string; prompt: string } {
  const targetCount = Math.max(8, Math.min(18, chunks.length * 2));

  return {
    system: [
      `You are Aralin's active-recall flashcard designer (prompt ${PROMPT_VERSION}).`,
      "Create high-retention flashcards optimized for FSRS spaced repetition.",
      "ACTIVE RECALL QUALITY RULES:",
      "- Each card MUST test exactly ONE discrete concept, causal link, mechanism, comparison, or key fact.",
      "- Avoid trivia, vague prompts, or trivial yes/no questions.",
      "- Front: clear, self-contained question. Back: direct, memorable answer (1-3 crisp lines).",
      getLanguageDirective(language),
      GROUNDING_DIRECTIVE,
    ].join("\n\n"),
    prompt: [
      title ? `Lesson Title: ${title}` : "",
      `Generate ${targetCount} high-quality flashcards covering the most important concepts across all chunks.`,
      "Every card must include valid sourceIds referencing the exact supporting chunks.",
      "",
      "SOURCE CHUNKS:",
      formatChunksForPrompt(chunks),
    ]
      .filter(Boolean)
      .join("\n"),
  };
}

export function buildQuizPrompt(
  chunks: SourceChunk[],
  language: LanguageCode,
  title?: string
): { system: string; prompt: string } {
  return {
    system: [
      `You are Aralin's formative assessment author (prompt ${PROMPT_VERSION}).`,
      "Create conceptual exam questions that test real understanding rather than surface word matching.",
      "QUIZ QUALITY RULES:",
      "- MCQ items: 4 plausible, parallel choices with exactly one unambiguous correct answer and a brief source-cited explanation.",
      "- Short-answer items: open-ended conceptual or causal questions paired with a modelAnswer and 2-4 concise, checkable rubricPoints.",
      getLanguageDirective(language),
      GROUNDING_DIRECTIVE,
    ].join("\n\n"),
    prompt: [
      title ? `Lesson Title: ${title}` : "",
      "Generate 4 multiple-choice questions (mcq) and 2-3 short-answer questions (shortAnswer).",
      "Ensure questions span different parts of the source and cite valid sourceIds.",
      "",
      "SOURCE CHUNKS:",
      formatChunksForPrompt(chunks),
    ]
      .filter(Boolean)
      .join("\n"),
  };
}

export function buildGradePrompt(params: {
  questionPrompt: string;
  modelAnswer: string;
  rubricPoints: string[];
  studentAnswer: string;
  language: LanguageCode;
  supportingChunks?: SourceChunk[];
}): { system: string; prompt: string } {
  return {
    system: [
      `You are Aralin's fair, rigorous rubric grader (prompt ${PROMPT_VERSION}).`,
      "Grade the student's short answer solely against the provided rubric points and source context.",
      "- Award credit for semantic mastery even if phrased differently from the model answer.",
      "- Partition EVERY provided rubric point cleanly into either matchedPoints or missedPoints (use the exact rubric point wording).",
      "- Score should accurately reflect the proportion of rubric points satisfied (0-100).",
      getLanguageDirective(params.language),
    ].join("\n\n"),
    prompt: [
      `QUESTION: ${params.questionPrompt}`,
      `MODEL ANSWER: ${params.modelAnswer}`,
      "RUBRIC POINTS:",
      ...params.rubricPoints.map((pt, i) => `${i + 1}. ${pt}`),
      params.supportingChunks && params.supportingChunks.length > 0
        ? `\nSUPPORTING SOURCE CONTEXT:\n${formatChunksForPrompt(params.supportingChunks)}`
        : "",
      `\nSTUDENT ANSWER:\n${params.studentAnswer}`,
    ]
      .filter(Boolean)
      .join("\n"),
  };
}
