"use client";

import React from "react";
import { motion } from "motion/react";
import { Check, Loader2 } from "lucide-react";
import { BorderBeam } from "@/components/ui/border-beam";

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

  return (
    <div className="relative overflow-hidden rounded-2xl border border-border bg-surface p-6 sm:p-7 card-shadow space-y-5">
      <BorderBeam duration={5} />

      <div className="relative z-10 flex items-center justify-between gap-3">
        <div className="min-w-0">
          <h2 className="font-display text-2xl font-semibold text-ink">
            Building your lesson
          </h2>
          <p className="mt-1 text-xs text-ink-secondary truncate">
            {statusNote
              ? statusNote
              : chunkCount
                ? `Working across ${chunkCount} numbered source sections. Keep this tab open.`
                : "Reading your notes and checking citations..."}
          </p>
        </div>
        <Loader2 className="h-5 w-5 animate-spin text-accent shrink-0" />
      </div>

      <div className="relative z-10 h-1.5 w-full overflow-hidden rounded-full bg-surface-muted">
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

      <ol className="relative z-10 space-y-3">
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
