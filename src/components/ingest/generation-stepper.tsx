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
    label: "Reading and splitting notes",
    detail: "Turning your file or text into numbered [s#] source passages",
  },
  {
    id: "summary",
    label: "Summary and key terms",
    detail: "Writing an overview, section bullets, definitions, and exam notes",
  },
  {
    id: "flashcards",
    label: "Flashcards",
    detail: "Creating focused recall questions linked to source sections",
  },
  {
    id: "quiz",
    label: "Practice quiz",
    detail: "Writing multiple-choice and rubric-graded short-answer prompts",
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
  statusNote?: string | null;
}

export function GenerationStepper({
  stage,
  chunkCount,
  statusNote,
}: GenerationStepperProps) {
  const currentIdx = ORDER.indexOf(stage);
  const activeStepNumber = Math.min(4, Math.max(1, currentIdx));

  return (
    <div className="relative w-full min-w-0 overflow-hidden rounded-2xl border border-border bg-white/95 p-4 sm:p-7 card-shadow space-y-5">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 flex-1 space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center rounded-full bg-accent-soft px-2.5 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-[0.1em] text-accent-ink">
              Step {activeStepNumber} of 4
            </span>
            {chunkCount ? (
              <span className="font-mono text-[11px] text-ink-muted tabular-nums">
                {chunkCount} sections
              </span>
            ) : null}
          </div>
          <h2 className="font-editorial text-xl sm:text-2xl font-semibold tracking-[-0.025em] text-ink">
            Building your lesson
          </h2>
          <p className="text-xs leading-relaxed text-ink-secondary break-words">
            {statusNote
              ? statusNote
              : chunkCount
                ? `Working across ${chunkCount} numbered source sections. Keep this tab open.`
                : "Reading your notes and checking citations..."}
          </p>
        </div>
        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-accent-soft text-accent">
          <Loader2 className="h-4 w-4 animate-spin" />
        </div>
      </div>

      <div className="relative h-1.5 w-full overflow-hidden rounded-full bg-surface-muted">
        <motion.div
          className="h-full rounded-full bg-accent"
          initial={{ width: "10%" }}
          animate={{
            width: `${Math.min(98, Math.max(12, (currentIdx / 5) * 100))}%`,
          }}
          transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
        />
        <div className="animate-shimmer pointer-events-none absolute inset-0 bg-gradient-to-r from-transparent via-white/35 to-transparent" />
      </div>

      <ol className="space-y-2.5 sm:space-y-3">
        {STEPS.map((step) => {
          const stepIdx = ORDER.indexOf(step.id);
          const isDone = currentIdx > stepIdx;
          const isActive = currentIdx === stepIdx;

          return (
            <motion.li
              key={step.id}
              initial={false}
              animate={{
                opacity: isDone || isActive ? 1 : 0.5,
              }}
              className={`flex min-w-0 items-start gap-3 rounded-xl border px-3.5 py-3 transition-colors sm:px-4 ${
                isActive
                  ? "border-accent-border bg-accent-soft/50"
                  : isDone
                    ? "border-success-border/65 bg-success-soft/40"
                    : "border-border bg-bg/55"
              }`}
            >
              <span
                className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full border text-xs font-semibold ${
                  isDone
                    ? "border-success bg-success text-white"
                    : isActive
                      ? "border-accent bg-accent text-white"
                      : "border-border-strong bg-white text-ink-muted"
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
                <p className="text-sm font-semibold text-ink break-words">
                  {step.label}
                </p>
                <p className="mt-0.5 text-xs leading-relaxed text-ink-secondary break-words">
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
