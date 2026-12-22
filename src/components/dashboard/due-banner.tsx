"use client";

import React from "react";
import Link from "next/link";
import { CheckCircle2, Play, Sparkles } from "lucide-react";
import { ProgressRing } from "@/components/motion/progress-ring";
import { Button } from "@/components/ui/button";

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
    <section className="rounded-2xl border border-border bg-surface p-5 sm:p-6 paper-shadow">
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
                  {totalDue} card{totalDue === 1 ? "" : "s"} due today
                </h2>
                <p className="mt-0.5 text-sm text-ink-secondary">
                  {nextDueLessonTitle
                    ? `Up next: ${nextDueLessonTitle}`
                    : "Stay on your FSRS curve with a quick 3-minute session."}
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
                    ? `${totalCards} flashcards tracked across your local library.`
                    : "Create your first lesson from notes or a PDF to begin."}
                </p>
              </>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {totalDue > 0 && nextDueLessonId ? (
            <Link href={`/lessons/${nextDueLessonId}/review`}>
              <Button size="md">
                <Play className="h-4 w-4 fill-current" />
                <span>Start Due Review</span>
              </Button>
            </Link>
          ) : (
            <Link href="/new">
              <Button size="md">
                <Sparkles className="h-4 w-4" />
                <span>Create Lesson</span>
              </Button>
            </Link>
          )}
        </div>
      </div>
    </section>
  );
}
