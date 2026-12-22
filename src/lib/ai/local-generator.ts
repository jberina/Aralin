import type {
  LanguageCode,
  LessonSummary,
  QuizQuestion,
  SourceChunk,
} from "@/lib/db/types";

function splitSentences(text: string): string[] {
  return text
    .replace(/\s+/g, " ")
    .split(/(?<=[.!?])\s+/)
    .map((s) => s.trim())
    .filter((s) => s.length >= 24);
}

function cleanSentence(s: string): string {
  return s.replace(/\s+/g, " ").trim();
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
              definition: cleanSentence(match[2]),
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

  // Fallback to chunk headings if few explicit "X is Y" sentences exist
  if (found.length < 3) {
    for (const chunk of chunks) {
      if (found.length >= 5) break;
      const term = chunk.heading?.trim();
      if (!term || seenTerms.has(term.toLowerCase())) continue;
      const firstSentence = splitSentences(chunk.text)[0] ?? truncateText(chunk.text, 170);
      seenTerms.add(term.toLowerCase());
      found.push({
        term,
        definition: cleanSentence(firstSentence),
        sourceIds: [chunk.id],
      });
    }
  }

  return found;
}

/**
 * Deterministic citation-grounded summary builder used automatically
 * when no external AI key is set on the server or browser.
 */
export function buildLocalLessonSummary(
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

  // Group chunks into 2-4 readable study sections
  const groupCount = Math.min(4, Math.max(1, Math.ceil(chunks.length / 2)));
  const perGroup = Math.ceil(chunks.length / groupCount);
  const sections: LessonSummary["sections"] = [];

  for (let g = 0; g < groupCount; g++) {
    const slice = chunks.slice(g * perGroup, (g + 1) * perGroup);
    if (slice.length === 0) continue;

    const sectionTitle =
      slice[0].heading ??
      (language === "fil"
        ? `Bahagi ${g + 1}`
        : `Core Notes (Part ${g + 1})`);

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

    sections.push({
      title: sectionTitle,
      bullets: bullets.slice(0, 5),
    });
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
      point: truncateText(cleanSentence(salient), 220),
      sourceIds: [chunk.id],
    });
  }

  return {
    tldr,
    sections,
    definitions,
    examTakeaways,
  };
}

/**
 * Deterministic active-recall flashcard builder grounded strictly in source chunks.
 */
export function buildLocalFlashcards(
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

    const primaryAnswer = sentences.slice(0, 2).join(" ") || truncateText(chunk.text, 240);
    cards.push({
      front:
        language === "fil"
          ? `Ano ang pangunahing paliwanag sa paksang "${topic}"?`
          : `Explain the core idea covered in "${topic}".`,
      back: truncateText(cleanSentence(primaryAnswer), 260),
      sourceIds: [chunk.id],
    });

    if (sentences.length >= 3 && cards.length < 12) {
      const detail = sentences[sentences.length - 1];
      cards.push({
        front:
          language === "fil"
            ? `Anong mahalagang detalye o bunga ang nakasaad tungkol sa "${topic}"?`
            : `What key outcome or supporting detail is noted under "${topic}"?`,
        back: truncateText(cleanSentence(detail), 240),
        sourceIds: [chunk.id],
      });
    }
  }

  return cards.slice(0, 12);
}

/**
 * Deterministic MCQ + rubric short-answer quiz builder grounded in source chunks.
 */
export function buildLocalQuiz(
  chunks: SourceChunk[],
  language: LanguageCode,
  lessonId: string
): QuizQuestion[] {
  const questions: QuizQuestion[] = [];
  const statements = chunks.map((chunk) => ({
    chunk,
    topic: chunk.heading ?? (language === "fil" ? `Bahagi ${chunk.index + 1}` : `Section ${chunk.index + 1}`),
    sentence: truncateText(
      splitSentences(chunk.text)[0] ?? chunk.text,
      150
    ),
  }));

  // Build up to 4 MCQs if we have enough distinct passages for distractors
  const mcqTarget = Math.min(4, statements.length);
  if (statements.length >= 2) {
    for (let i = 0; i < mcqTarget; i++) {
      const target = statements[i];
      const distractors = statements
        .filter((_, idx) => idx !== i)
        .map((s) => s.sentence)
        .slice(0, 3);

      while (distractors.length < 3) {
        distractors.push(
          language === "fil"
            ? "Hindi ito binanggit o sinuportahan sa ibinigay na babasahin."
            : "This claim is not stated or supported anywhere in the source text."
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

  // Build 2-3 short-answer questions with checkable rubric points
  const saChunks = chunks.slice(0, Math.min(3, chunks.length));
  saChunks.forEach((chunk, idx) => {
    const sentences = splitSentences(chunk.text);
    const topic =
      chunk.heading ??
      (language === "fil" ? `seksyon ${chunk.id}` : `section ${chunk.id}`);
    const rubricPoints = (sentences.length >= 2 ? sentences.slice(0, 3) : [chunk.text]).map(
      (s) => truncateText(cleanSentence(s), 140)
    );

    questions.push({
      id: `${lessonId}-sa-${idx + 1}`,
      lessonId,
      type: "short_answer",
      prompt:
        language === "fil"
          ? `Ipaliwanag sa sariling salita ang mahahalagang punto tungkol sa "${topic}".`
          : `In your own words, explain the main ideas and details covered in "${topic}".`,
      modelAnswer: truncateText(cleanSentence(sentences.slice(0, 3).join(" ") || chunk.text), 380),
      rubricPoints,
      explanation:
        language === "fil"
          ? `Batay sa ${chunk.id}, tiyaking nabanggit ang mga pangunahing punto ng seksyong ito.`
          : `Grounded in ${chunk.id}; cover the main ideas listed in the rubric points.`,
      sourceIds: [chunk.id],
    });
  });

  return questions;
}
