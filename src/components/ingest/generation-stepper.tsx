"use client";

import React from "react";
import { motion } from "motion/react";
import { Check, Loader2 } from "lucide-react";

export type PipelineStage =
  | "idle"
  | "parsing"
  | "summary"
  | "flashcards"
  | "quiz"
  | "saving";

const STEPS: Array<{
  id: Exclude<PipelineStage, "idle" | "saving">;
  label: string;
  detail: string;
}> = [
  {
    id: "parsing",
    label: "Parsing & Chunking",
    detail: "Extracting clean text into deterministic [s#] source passages",
  },
  {
    id: "summary",
    label: "Citation-Linked Summary",
    detail: "Distilling TL;DR, sections, definitions, and exam takeaways",
  },
  {
    id: "flashcards",
    label: "FSRS Flashcards",
    detail: "Authoring single-concept active recall prompts with citations",
  },
  {
    id: "quiz",
    label: "MCQ & Rubric Quiz",
    detail: "Building conceptual questions and checkable grading rubrics",
  },
];

const ORDER: PipelineStage[] = [
  "idle",
  "parsing",
  "summary",
  "flashcards",
  "quiz",
  "saving",
];

interface GenerationStepperProps {
  stage: PipelineStage;
  chunkCount?: number;
}

export function GenerationStepper({
  stage,
  chunkCount,
}: GenerationStepperProps) {
  const currentIdx = ORDER.indexOf(stage);

  return (
    <div className="rounded-2xl border border-border bg-surface p-6 sm:p-7 card-shadow space-y-5">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-2xl font-semibold text-ink">
            Building your study workspace
          </h2>
          <p className="mt-1 text-xs text-ink-secondary">
            {chunkCount
              ? `Working across ${chunkCount} numbered source sections. Keep this tab open.`
              : "Preparing your notes and validating citations..."}
          </p>
        </div>
        <Loader2 className="h-5 w-5 animate-spin text-accent shrink-0" />
      </div>

      {/* Shimmer progress bar */}
      <div className="relative h-1.5 w-full overflow-hidden rounded-full bg-surface-muted">
        <motion.div
          className="h-full rounded-full bg-accent"
          initial={{ width: "8%" }}
          animate={{
            width: `${Math.min(98, Math.max(12, ((currentIdx) / 5) * 100))}%`,
          }}
          transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
        />
        <div className="animate-shimmer pointer-events-none absolute inset-0 bg-gradient-to-r from-transparent via-white/35 to-transparent" />
      </div>

      <ol className="space-y-3">
        {STEPS.map((step) => {
          const stepIdx = ORDER.indexOf(step.id);
          const isDone = currentIdx > stepIdx;
          const isActive = currentIdx === stepIdx;

          return (
            <motion.li
              key={step.id}
              initial={false}
              animate={{
                opacity: isDone || isActive ? 1 : 0.48,
              }}
              className={`flex items-start gap-3.5 rounded-xl border px-4 py-3 transition-colors ${
                isActive
                  ? "border-accent-border bg-accent-soft/45"
                  : isDone
                    ? "border-success-border/60 bg-success-soft/35"
                    : "border-border bg-bg/50"
              }`}
            >
              <span
                className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full border text-xs font-semibold ${
                  isDone
                    ? "border-success bg-success text-white"
                    : isActive
                      ? "border-accent bg-accent text-white"
                      : "border-border-strong bg-surface text-ink-muted"
                }`}
              >
                {isDone ? (
                  <Check className="h-3.5 w-3.5" />
                ) : isActive ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <span className="h-1.5 w-1.5 rounded-full bg-current" />
                )}
              </span>

              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold text-ink">{step.label}</p>
                <p className="mt-0.5 text-xs text-ink-secondary">
                  {step.detail}
                </p>
              </div>
            </motion.li>
          );
        })}
      </ol>
    </div>
  );
}
