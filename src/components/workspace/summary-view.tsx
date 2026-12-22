"use client";

import React from "react";
import { BookMarked, Compass, Lightbulb } from "lucide-react";
import type { LanguageCode, LessonSummary } from "@/lib/db/types";
import { CitationPill } from "./citation-pill";

interface SummaryViewProps {
  summary: LessonSummary | null;
  language: LanguageCode;
  activeSourceId: string | null;
  onJumpToSource: (sourceId: string) => void;
}

export function SummaryView({
  summary,
  language,
  activeSourceId,
  onJumpToSource,
}: SummaryViewProps) {
  if (!summary) {
    return (
      <div className="rounded-2xl border border-dashed border-border bg-surface p-10 text-center">
        <p className="font-display text-lg text-ink">
          No summary has been generated for this lesson yet.
        </p>
        <p className="mt-1 text-sm text-ink-secondary">
          Upload or paste study notes in New Lesson to generate a citation-linked summary.
        </p>
      </div>
    );
  }

  const copy =
    language === "fil"
      ? {
          tldr: "Buod (TL;DR)",
          sections: "Mga Pangunahing Konsepto",
          definitions: "Mga Susing Termino at Kahulugan",
          takeaways: "Mahahalagang Paalala sa Pagsusulit",
          citeHint: "Pindutin ang alinmang [s#] upang makita ang pinagmulang talata.",
        }
      : {
          tldr: "Overview (TL;DR)",
          sections: "Key Concepts & Breakdown",
          definitions: "Key Terms & Definitions",
          takeaways: "High-Yield Exam Takeaways",
          citeHint: "Click any [s#] tag to jump straight to its source passage.",
        };

  return (
    <div className="space-y-8 pb-8 max-w-[74ch]">
      {/* TL;DR Overview */}
      <section className="rounded-2xl border border-border bg-surface-subtle/75 p-5 sm:p-6">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-accent-ink">
            <Compass className="h-4 w-4" />
            <h2 className="text-xs font-semibold tracking-wide uppercase">
              {copy.tldr}
            </h2>
          </div>
          <span className="text-[11px] text-ink-muted hidden sm:inline">
            {copy.citeHint}
          </span>
        </div>
        <p className="mt-3 font-display text-[19px] leading-[1.6] text-ink">
          {summary.tldr}
        </p>
      </section>

      {/* Structured Sections */}
      <section className="space-y-6">
        <h2 className="font-display text-2xl font-semibold tracking-[-0.015em] text-ink">
          {copy.sections}
        </h2>

        <div className="space-y-6">
          {summary.sections.map((section, idx) => (
            <div
              key={`${section.title}-${idx}`}
              className="rounded-2xl border border-border bg-surface p-5 sm:p-6 paper-shadow"
            >
              <h3 className="font-display text-lg font-semibold text-ink">
                {section.title}
              </h3>
              <ul className="mt-3.5 space-y-3">
                {section.bullets.map((bullet, bIdx) => (
                  <li
                    key={bIdx}
                    className="flex items-start gap-3 text-[15px] leading-[1.65] text-ink-secondary"
                  >
                    <span
                      aria-hidden="true"
                      className="mt-2.5 h-1.5 w-1.5 shrink-0 rounded-full bg-accent"
                    />
                    <span className="flex-1">
                      <span className="text-ink">{bullet.text}</span>
                      {bullet.sourceIds.length > 0 && (
                        <span className="ml-1.5 inline-flex flex-wrap items-center gap-1 align-baseline">
                          {bullet.sourceIds.map((sid) => (
                            <CitationPill
                              key={sid}
                              sourceId={sid}
                              active={activeSourceId === sid}
                              onSelect={onJumpToSource}
                            />
                          ))}
                        </span>
                      )}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </section>

      {/* Key Definitions */}
      {summary.definitions.length > 0 && (
        <section className="space-y-4">
          <div className="flex items-center gap-2">
            <BookMarked className="h-5 w-5 text-accent" />
            <h2 className="font-display text-2xl font-semibold tracking-[-0.015em] text-ink">
              {copy.definitions}
            </h2>
          </div>

          <div className="divide-y divide-border overflow-hidden rounded-2xl border border-border bg-surface paper-shadow">
            {summary.definitions.map((item, idx) => (
              <div
                key={`${item.term}-${idx}`}
                className="grid gap-2 p-4 sm:grid-cols-[200px_1fr] sm:gap-5 sm:p-5"
              >
                <div className="font-semibold text-sm text-ink">
                  {item.term}
                </div>
                <div className="text-sm leading-relaxed text-ink-secondary">
                  {item.definition}
                  {item.sourceIds.length > 0 && (
                    <span className="ml-1.5 inline-flex flex-wrap gap-1 align-baseline">
                      {item.sourceIds.map((sid) => (
                        <CitationPill
                          key={sid}
                          sourceId={sid}
                          active={activeSourceId === sid}
                          onSelect={onJumpToSource}
                        />
                      ))}
                    </span>
                  )}
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* High-Yield Exam Takeaways */}
      {summary.examTakeaways.length > 0 && (
        <section className="rounded-2xl border border-highlight/35 bg-highlight-soft/55 p-5 sm:p-6">
          <div className="flex items-center gap-2 text-ink">
            <Lightbulb className="h-4 w-4 text-highlight" />
            <h2 className="font-display text-xl font-semibold">
              {copy.takeaways}
            </h2>
          </div>
          <ol className="mt-4 space-y-3">
            {summary.examTakeaways.map((takeaway, idx) => (
              <li
                key={idx}
                className="flex items-start gap-3 text-sm leading-relaxed text-ink"
              >
                <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-surface font-mono text-[11px] font-semibold text-accent-ink border border-border tabular-nums">
                  {idx + 1}
                </span>
                <span className="flex-1">
                  {takeaway.point}
                  {takeaway.sourceIds.length > 0 && (
                    <span className="ml-1.5 inline-flex flex-wrap gap-1 align-baseline">
                      {takeaway.sourceIds.map((sid) => (
                        <CitationPill
                          key={sid}
                          sourceId={sid}
                          active={activeSourceId === sid}
                          onSelect={onJumpToSource}
                        />
                      ))}
                    </span>
                  )}
                </span>
              </li>
            ))}
          </ol>
        </section>
      )}
    </div>
  );
}
