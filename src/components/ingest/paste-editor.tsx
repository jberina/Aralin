"use client";

import React, { useMemo } from "react";
import { countWords, MAX_WORD_COUNT, MIN_WORD_COUNT } from "@/lib/ingest/chunker";

interface PasteEditorProps {
  value: string;
  onChange: (value: string) => void;
  disabled?: boolean;
}

export function PasteEditor({ value, onChange, disabled }: PasteEditorProps) {
  const metrics = useMemo(() => {
    const words = countWords(value);
    const estChunks = words === 0 ? 0 : Math.min(60, Math.max(1, Math.ceil(words / 180)));
    const pct = Math.min(100, Math.round((words / MAX_WORD_COUNT) * 100));
    return { words, estChunks, pct };
  }, [value]);

  const overCap = metrics.words > MAX_WORD_COUNT;
  const tooShort = metrics.words > 0 && metrics.words < MIN_WORD_COUNT;

  return (
    <div className="space-y-2.5">
      <textarea
        rows={11}
        disabled={disabled}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder="Paste lecture notes, textbook excerpts, or Markdown outlines here... Headings like '## Phase 1' or numbered sections are automatically preserved as citable chunks."
        className="w-full resize-y rounded-2xl border border-border bg-surface p-4 sm:p-5 text-base sm:text-sm leading-[1.7] text-ink placeholder:text-ink-muted focus:border-accent focus:outline-none disabled:opacity-60"
      />

      <div className="flex flex-wrap items-center justify-between gap-3 px-1 text-xs">
        <div className="flex items-center gap-3 font-mono text-ink-muted tabular-nums">
          <span className={overCap ? "text-danger font-semibold" : undefined}>
            {metrics.words.toLocaleString()} / {MAX_WORD_COUNT.toLocaleString()} words
          </span>
          <span>·</span>
          <span>~{metrics.estChunks} source chunks</span>
        </div>

        <div className="text-ink-muted">
          {overCap ? (
            <span className="text-danger">
              Over the 15,000 word cap. Extra text will be trimmed cleanly.
            </span>
          ) : tooShort ? (
            <span className="text-highlight">
              Add at least {MIN_WORD_COUNT - metrics.words} more word
              {MIN_WORD_COUNT - metrics.words === 1 ? "" : "s"} to generate.
            </span>
          ) : (
            <span>Ready to parse into numbered [s#] citations</span>
          )}
        </div>
      </div>

      {/* Subtle word-cap meter */}
      <div className="h-1 w-full overflow-hidden rounded-full bg-surface-muted">
        <div
          style={{ width: `${metrics.pct}%` }}
          className={`h-full rounded-full transition-all duration-200 ${
            overCap ? "bg-danger" : "bg-accent"
          }`}
        />
      </div>
    </div>
  );
}
