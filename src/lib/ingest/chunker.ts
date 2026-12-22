import type { SourceChunk } from "@/lib/db/types";

export const MAX_WORD_COUNT = 15_000;
export const MAX_CHUNK_COUNT = 60;
export const MIN_WORD_COUNT = 25;

export interface ChunkingResult {
  chunks: SourceChunk[];
  wordCount: number;
  truncated: boolean;
  suggestedTitle: string;
}

function normalizeWhitespace(input: string): string {
  return input
    .replace(/\r\n/g, "\n")
    .replace(/\r/g, "\n")
    .replace(/\u00a0/g, " ")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

export function countWords(text: string): number {
  const trimmed = text.trim();
  if (!trimmed) return 0;
  return trimmed.split(/\s+/).length;
}

function detectHeading(line: string): string | null {
  const trimmed = line.trim();
  if (!trimmed || trimmed.length > 110) return null;

  // Markdown heading: # Heading, ## Heading, ### Heading
  const mdMatch = trimmed.match(/^#{1,4}\s+(.+)$/);
  if (mdMatch) {
    return mdMatch[1].replace(/[#*`]+$/g, "").trim();
  }

  // Numbered or Roman section heading without terminal sentence punctuation
  if (
    /^(?:(?:Chapter|Module|Unit|Lesson|Part|Section|Kabanata|Aralin|Bahagi)\s+[\dIVX]+[:.\s-]*|\d+(?:\.\d+)*\.?\s+)[A-Z\u00C0-\u017F]/.test(
      trimmed
    ) &&
    !/[.!?]$/.test(trimmed) &&
    countWords(trimmed) <= 14
  ) {
    return trimmed;
  }

  // Short standalone ALL-CAPS heading line (at least 2 words or 5+ letters)
  if (
    trimmed.length >= 5 &&
    trimmed.length <= 72 &&
    /[A-Z]{4,}/.test(trimmed) &&
    trimmed === trimmed.toUpperCase() &&
    !/[.!?]$/.test(trimmed)
  ) {
    return trimmed
      .toLowerCase()
      .replace(/(^|\s)\S/g, (ch) => ch.toUpperCase());
  }

  return null;
}

function splitLongParagraph(text: string, targetWords: number): string[] {
  const sentences = text.match(/[^.!?]+(?:[.!?]+(?=\s|$)|$)/g) ?? [text];
  const segments: string[] = [];
  let current = "";
  let currentWords = 0;

  for (const rawSentence of sentences) {
    const sentence = rawSentence.trim();
    if (!sentence) continue;
    const words = countWords(sentence);

    if (currentWords > 0 && currentWords + words > targetWords) {
      segments.push(current.trim());
      current = sentence;
      currentWords = words;
    } else {
      current = current ? `${current} ${sentence}` : sentence;
      currentWords += words;
    }
  }

  if (current.trim()) {
    segments.push(current.trim());
  }

  return segments.length > 0 ? segments : [text.trim()];
}

export function deriveTitleFromSource(
  text: string,
  fallbackName?: string
): string {
  const cleanedFallback = fallbackName
    ? fallbackName
        .replace(/\.[^.]+$/, "")
        .replace(/[_-]+/g, " ")
        .trim()
    : "";

  const firstLines = normalizeWhitespace(text)
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean)
    .slice(0, 6);

  for (const line of firstLines) {
    const heading = detectHeading(line);
    if (heading && heading.length >= 4 && heading.length <= 90) {
      return heading;
    }
  }

  if (cleanedFallback && cleanedFallback.length >= 3) {
    return cleanedFallback.slice(0, 90);
  }

  const firstSentence = firstLines[0]?.split(/[.!?]/)[0]?.trim() ?? "";
  if (firstSentence.length >= 6) {
    return firstSentence.length > 72
      ? `${firstSentence.slice(0, 69).trim()}...`
      : firstSentence;
  }

  return "Untitled Study Lesson";
}

/**
 * Deterministically chunks extracted text into numbered SourceChunk[] (s1, s2, ...).
 * Preserves headings, respects MAX_WORD_COUNT (~15k words) and MAX_CHUNK_COUNT (60).
 */
export function chunkSourceText(
  rawText: string,
  options?: { fallbackTitle?: string; maxChunks?: number; maxWords?: number }
): ChunkingResult {
  const maxChunks = options?.maxChunks ?? MAX_CHUNK_COUNT;
  const maxWords = options?.maxWords ?? MAX_WORD_COUNT;
  const normalized = normalizeWhitespace(rawText);

  if (!normalized) {
    return {
      chunks: [],
      wordCount: 0,
      truncated: false,
      suggestedTitle: deriveTitleFromSource("", options?.fallbackTitle),
    };
  }

  const allWords = normalized.split(/\s+/);
  const totalWords = allWords.length;
  let workingText = normalized;
  let truncated = false;

  if (totalWords > maxWords) {
    // Truncate cleanly around the word limit while preserving paragraph breaks
    let seenWords = 0;
    const keptLines: string[] = [];
    for (const line of normalized.split("\n")) {
      const lineWords = countWords(line);
      if (seenWords + lineWords > maxWords) {
        const remaining = maxWords - seenWords;
        if (remaining > 0) {
          keptLines.push(line.trim().split(/\s+/).slice(0, remaining).join(" "));
        }
        truncated = true;
        break;
      }
      keptLines.push(line);
      seenWords += lineWords;
    }
    workingText = keptLines.join("\n").trim();
  }

  const effectiveWords = countWords(workingText);
  // Scale target words per chunk so long documents stay within maxChunks cleanly
  const targetWordsPerChunk = Math.max(
    140,
    Math.min(300, Math.ceil(effectiveWords / Math.min(maxChunks, 24)))
  );
  const minMergeWords = Math.floor(targetWordsPerChunk * 0.45);

  const blocks = workingText.split(/\n{2,}/);
  const rawUnits: Array<{ heading?: string; text: string }> = [];
  let pendingHeading: string | undefined;

  for (const block of blocks) {
    const lines = block
      .split("\n")
      .map((l) => l.trim())
      .filter(Boolean);
    if (lines.length === 0) continue;

    if (lines.length === 1) {
      const heading = detectHeading(lines[0]);
      if (heading) {
        pendingHeading = heading;
        continue;
      }
    }

    let bodyLines = lines;
    const firstHeading = detectHeading(lines[0]);
    if (firstHeading && lines.length > 1) {
      pendingHeading = firstHeading;
      bodyLines = lines.slice(1);
    }

    const paragraph = bodyLines.join(" ").replace(/\s+/g, " ").trim();
    if (!paragraph) continue;

    if (countWords(paragraph) > targetWordsPerChunk * 1.4) {
      const parts = splitLongParagraph(paragraph, targetWordsPerChunk);
      parts.forEach((part, idx) => {
        rawUnits.push({
          heading: idx === 0 ? pendingHeading : undefined,
          text: part,
        });
      });
      pendingHeading = undefined;
    } else {
      rawUnits.push({ heading: pendingHeading, text: paragraph });
      pendingHeading = undefined;
    }
  }

  // Merge adjacent small blocks under the same section
  const merged: Array<{ heading?: string; text: string }> = [];
  for (const unit of rawUnits) {
    const last = merged[merged.length - 1];
    if (
      last &&
      !unit.heading &&
      countWords(last.text) + countWords(unit.text) <= targetWordsPerChunk &&
      countWords(last.text) < minMergeWords + 80
    ) {
      last.text = `${last.text}\n\n${unit.text}`;
    } else {
      merged.push({ ...unit });
    }
  }

  // If still above maxChunks, iteratively merge neighboring pairs until <= maxChunks
  while (merged.length > maxChunks) {
    let bestIdx = 0;
    let smallestCombined = Number.MAX_SAFE_INTEGER;
    for (let i = 0; i < merged.length - 1; i++) {
      const combined = countWords(merged[i].text) + countWords(merged[i + 1].text);
      if (combined < smallestCombined) {
        smallestCombined = combined;
        bestIdx = i;
      }
    }
    const combinedHeading = merged[bestIdx].heading ?? merged[bestIdx + 1].heading;
    merged[bestIdx] = {
      heading: combinedHeading,
      text: `${merged[bestIdx].text}\n\n${merged[bestIdx + 1].text}`,
    };
    merged.splice(bestIdx + 1, 1);
  }

  const chunks: SourceChunk[] = merged.map((item, idx) => ({
    id: `s${idx + 1}`,
    index: idx,
    ...(item.heading ? { heading: item.heading } : {}),
    text: item.text,
  }));

  return {
    chunks,
    wordCount: effectiveWords,
    truncated,
    suggestedTitle: deriveTitleFromSource(workingText, options?.fallbackTitle),
  };
}
