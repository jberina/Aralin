"use client";

import React from "react";
import Link from "next/link";
import { ArrowLeft, CheckCircle2, LayoutGrid, RotateCcw } from "lucide-react";
import type { Flashcard } from "@/lib/db/types";
import { formatIntervalDuration, type StudyRating } from "@/lib/fsrs/scheduler";
import { ProgressRing } from "@/components/motion/progress-ring";
import { NumberTicker } from "@/components/ui/number-ticker";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";

export interface CompletedReviewItem {
  card: Flashcard;
  rating: StudyRating;
  nextDue: string;
}

interface SessionSummaryProps {
  lessonId: string;
  lessonTitle: string;
  results: CompletedReviewItem[];
  onPracticeAgain: () => void;
}

export function SessionSummary({
  lessonId,
  lessonTitle,
  results,
  onPracticeAgain,
}: SessionSummaryProps) {
  const counts: Record<StudyRating, number> = { 1: 0, 2: 0, 3: 0, 4: 0 };
  for (const r of results) {
    counts[r.rating] += 1;
  }

  const retained = counts[2] + counts[3] + counts[4];
  const retentionPct =
    results.length > 0 ? Math.round((retained / results.length) * 100) : 100;

  const now = new Date();

  return (
    <div className="mx-auto max-w-2xl space-y-6 py-8">
      <div className="rounded-2xl border border-border bg-surface p-6 sm:p-8 card-shadow">
        <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-2">
            <div className="inline-flex items-center gap-2 text-success">
              <CheckCircle2 className="h-5 w-5" />
              <span className="text-xs font-semibold uppercase tracking-wide">
                Session complete
              </span>
            </div>
            <h1 className="font-display text-3xl font-semibold text-ink">
              {lessonTitle}
            </h1>
            <p className="text-sm text-ink-secondary tabular-nums">
              {results.length} flashcard{results.length === 1 ? "" : "s"}{" "}
              reviewed. Next review dates saved on this device.
            </p>
          </div>
          <ProgressRing
            value={retentionPct}
            size={84}
            strokeWidth={6}
            tone={retentionPct >= 75 ? "success" : "highlight"}
            label={`${retentionPct}% session retention`}
          />
        </div>

        <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
          {[
            {
              rating: 1 as const,
              label: "Again",
              tone: "text-danger bg-danger-soft/60 border-danger-border",
            },
            {
              rating: 2 as const,
              label: "Hard",
              tone: "text-highlight bg-highlight-soft/60 border-highlight/30",
            },
            {
              rating: 3 as const,
              label: "Good",
              tone: "text-success bg-success-soft/60 border-success-border",
            },
            {
              rating: 4 as const,
              label: "Easy",
              tone: "text-accent-ink bg-accent-soft/70 border-accent-border",
            },
          ].map((stat) => (
            <div
              key={stat.rating}
              className={`rounded-xl border px-3.5 py-3 text-center ${stat.tone}`}
            >
              <p className="font-mono text-2xl font-bold tabular-nums">
                <NumberTicker value={counts[stat.rating]} />
              </p>
              <p className="mt-0.5 text-xs font-medium">{stat.label}</p>
            </div>
          ))}
        </div>

        <div className="mt-6 flex flex-wrap items-center gap-3 border-t border-border pt-5">
          <Link href={`/lessons/${lessonId}`}>
            <Button variant="primary">
              <ArrowLeft className="h-4 w-4" />
              <span>Back to lesson</span>
            </Button>
          </Link>
          <Link href="/dashboard">
            <Button variant="outline">
              <LayoutGrid className="h-4 w-4" />
              <span>Library</span>
            </Button>
          </Link>
          <Button variant="ghost" onClick={onPracticeAgain}>
            <RotateCcw className="h-4 w-4" />
            <span>Review again</span>
          </Button>
        </div>
      </div>

      {/* Upcoming review schedule */}
      {results.length > 0 && (
        <div className="rounded-2xl border border-border bg-surface p-5 sm:p-6 paper-shadow">
          <h2 className="font-display text-lg font-semibold text-ink">
            Upcoming review schedule
          </h2>
          <div className="mt-3 divide-y divide-border">
            {results.map((item, idx) => (
              <div
                key={`${item.card.id}-${idx}`}
                className="flex items-center justify-between gap-4 py-3 text-sm"
              >
                <p className="min-w-0 flex-1 truncate text-ink">
                  {item.card.front}
                </p>
                <Badge
                  variant="default"
                  className="shrink-0 font-mono tabular-nums"
                >
                  in {formatIntervalDuration(now, new Date(item.nextDue))}
                </Badge>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
