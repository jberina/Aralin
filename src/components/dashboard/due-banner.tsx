"use client";

import React from "react";
import Link from "next/link";
import { CheckCircle2, Play, Plus } from "lucide-react";
import { ProgressRing } from "@/components/motion/progress-ring";
import { NumberTicker } from "@/components/ui/number-ticker";
import { MagicCard } from "@/components/ui/magic-card";
import { ShimmerButton } from "@/components/ui/shimmer-button";

interface DueBannerProps {
  totalDue: number;
  totalCards: number;
  overallMastery: number;
  nextDueLessonId: string | null;
  nextDueLessonTitle: string | null;
}

export function DueBanner({
  totalDue,
  totalCards,
  overallMastery,
  nextDueLessonId,
  nextDueLessonTitle,
}: DueBannerProps) {
  return (
    <MagicCard className="p-5 sm:p-6">
      <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-4">
          <ProgressRing
            value={overallMastery}
            size={64}
            strokeWidth={5.5}
            tone={totalDue === 0 && totalCards > 0 ? "success" : "accent"}
            label={`${overallMastery}% overall mastery`}
          />
          <div>
            {totalDue > 0 ? (
              <>
                <h2 className="font-display text-2xl font-semibold text-ink tabular-nums">
                  <NumberTicker value={totalDue} /> flashcard
                  {totalDue === 1 ? "" : "s"} due today
                </h2>
                <p className="mt-0.5 text-sm text-ink-secondary">
                  {nextDueLessonTitle
                    ? `Up next: ${nextDueLessonTitle}`
                    : "A short review session keeps these fresh."}
                </p>
              </>
            ) : (
              <>
                <div className="flex items-center gap-2 text-success">
                  <CheckCircle2 className="h-5 w-5" />
                  <h2 className="font-display text-2xl font-semibold text-ink">
                    All caught up for today
                  </h2>
                </div>
                <p className="mt-0.5 text-sm text-ink-secondary tabular-nums">
                  {totalCards > 0
                    ? `${totalCards} flashcards tracked in your library.`
                    : "Create your first lesson from notes or a PDF to get started."}
                </p>
              </>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {totalDue > 0 && nextDueLessonId ? (
            <Link href={`/lessons/${nextDueLessonId}/review`}>
              <ShimmerButton size="md">
                <Play className="h-4 w-4 fill-current" />
                <span>Review due flashcards</span>
              </ShimmerButton>
            </Link>
          ) : (
            <Link href="/new">
              <ShimmerButton size="md">
                <Plus className="h-4 w-4" />
                <span>Create lesson</span>
              </ShimmerButton>
            </Link>
          )}
        </div>
      </div>
    </MagicCard>
  );
}
