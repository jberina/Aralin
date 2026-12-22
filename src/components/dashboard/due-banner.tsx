"use client";

import React from "react";
import Link from "next/link";
import { ArrowRight, CheckCircle2, Play, Plus } from "lucide-react";
import { ProgressRing } from "@/components/motion/progress-ring";
import { NumberTicker } from "@/components/ui/number-ticker";
import { MagicCard } from "@/components/ui/magic-card";
import { BorderBeam } from "@/components/ui/border-beam";
import { DotPattern } from "@/components/ui/dot-pattern";
import { ShimmerButton } from "@/components/ui/shimmer-button";

interface DueBannerProps {
  totalLessons: number;
  totalDue: number;
  totalCards: number;
  overallMastery: number;
  nextDueLessonId: string | null;
  nextDueLessonTitle: string | null;
}

export function DueBanner({
  totalLessons,
  totalDue,
  totalCards,
  overallMastery,
  nextDueLessonId,
  nextDueLessonTitle,
}: DueBannerProps) {
  return (
    <MagicCard className="relative p-5 sm:p-6 bg-white/85">
      {totalDue > 0 && <BorderBeam duration={8} />}
      <DotPattern
        width={20}
        height={20}
        cr={1}
        className="opacity-35 [mask-image:radial-gradient(420px_circle_at_90%_20%,white,transparent)]"
      />

      <div className="relative z-10 flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex items-center gap-4">
          <ProgressRing
            value={overallMastery}
            size={66}
            strokeWidth={5.5}
            tone={totalDue === 0 && totalCards > 0 ? "success" : "accent"}
            label={`${overallMastery}% overall mastery`}
          />
          <div>
            {totalDue > 0 ? (
              <>
                <span className="inline-flex items-center gap-1.5 font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-accent-ink">
                  <span className="h-1.5 w-1.5 rounded-full bg-accent" />
                  Daily review ready
                </span>
                <h2 className="mt-0.5 font-editorial text-2xl sm:text-[26px] font-semibold tracking-[-0.03em] text-ink tabular-nums">
                  <NumberTicker value={totalDue} /> flashcard
                  {totalDue === 1 ? "" : "s"} due today
                </h2>
                <p className="mt-0.5 text-sm text-ink-secondary">
                  {nextDueLessonTitle
                    ? `Up next: ${nextDueLessonTitle}`
                    : "A short review session keeps these concepts sharp."}
                </p>
              </>
            ) : (
              <>
                <div className="flex items-center gap-1.5 text-success">
                  <CheckCircle2 className="h-4 w-4" />
                  <span className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em]">
                    Shelf up to date
                  </span>
                </div>
                <h2 className="mt-0.5 font-editorial text-2xl sm:text-[26px] font-semibold tracking-[-0.03em] text-ink">
                  All caught up for today
                </h2>
                <p className="mt-0.5 text-sm text-ink-secondary tabular-nums">
                  {totalCards > 0
                    ? `${totalCards} flashcards scheduled across your library.`
                    : "Create your first lesson from notes or a PDF to begin."}
                </p>
              </>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-4 sm:gap-5">
          {/* Editorial Swiss stat strip */}
          <div className="hidden sm:grid grid-cols-3 divide-x divide-border rounded-full border border-border bg-bg/75 px-4 py-2 text-center">
            <div className="px-3">
              <div className="font-mono text-sm font-bold text-ink tabular-nums">
                <NumberTicker value={totalLessons} />
              </div>
              <div className="text-[10px] font-medium uppercase tracking-[0.08em] text-ink-muted">
                Topics
              </div>
            </div>
            <div className="px-3">
              <div className="font-mono text-sm font-bold text-ink tabular-nums">
                <NumberTicker value={totalCards} />
              </div>
              <div className="text-[10px] font-medium uppercase tracking-[0.08em] text-ink-muted">
                Cards
              </div>
            </div>
            <div className="px-3">
              <div className="font-mono text-sm font-bold text-ink tabular-nums">
                <NumberTicker value={overallMastery} />%
              </div>
              <div className="text-[10px] font-medium uppercase tracking-[0.08em] text-ink-muted">
                Mastery
              </div>
            </div>
          </div>

          {totalDue > 0 && nextDueLessonId ? (
            <Link href={`/lessons/${nextDueLessonId}/review`}>
              <ShimmerButton size="md" className="rounded-full px-5">
                <Play className="h-3.5 w-3.5 fill-current" />
                <span>Review due cards</span>
              </ShimmerButton>
            </Link>
          ) : (
            <Link href="/new">
              <ShimmerButton size="md" className="rounded-full px-5">
                <Plus className="h-4 w-4" />
                <span>New lesson</span>
                <ArrowRight className="h-3.5 w-3.5 transition-transform duration-200 group-hover:-rotate-45" />
              </ShimmerButton>
            </Link>
          )}
        </div>
      </div>
    </MagicCard>
  );
}
