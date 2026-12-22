"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { ArrowLeft, ArrowRight, Layers, Play, RotateCw } from "lucide-react";
import type { Flashcard, LanguageCode } from "@/lib/db/types";
import {
  computeMasteryPercent,
  getCardStateLabel,
  isCardDue,
} from "@/lib/fsrs/scheduler";
import { SpringCard } from "@/components/motion/spring-card";
import { ProgressRing } from "@/components/motion/progress-ring";
import { MagicCard } from "@/components/ui/magic-card";
import { NumberTicker } from "@/components/ui/number-ticker";
import { ShimmerButton } from "@/components/ui/shimmer-button";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { CitationPill } from "./citation-pill";

interface FlashcardsViewProps {
  lessonId: string;
  language: LanguageCode;
  flashcards: Flashcard[];
  activeSourceId: string | null;
  onJumpToSource: (sourceId: string) => void;
}

export function FlashcardsView({
  lessonId,
  language,
  flashcards,
  activeSourceId,
  onJumpToSource,
}: FlashcardsViewProps) {
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [isFlipped, setIsFlipped] = useState(false);

  const dueCount = useMemo(
    () => flashcards.filter((c) => isCardDue(c)).length,
    [flashcards]
  );
  const mastery = useMemo(
    () => computeMasteryPercent(flashcards),
    [flashcards]
  );

  if (flashcards.length === 0) {
    return (
      <div className="rounded-2xl border border-dashed border-border bg-surface p-10 text-center">
        <Layers className="mx-auto h-7 w-7 text-ink-muted" />
        <p className="mt-3 font-display text-lg text-ink">No flashcards yet</p>
        <p className="mt-1 text-sm text-ink-secondary">
          Create a lesson from notes to build a flashcard deck.
        </p>
      </div>
    );
  }

  const safeIndex = Math.min(selectedIndex, flashcards.length - 1);
  const activeCard = flashcards[safeIndex];

  const handleSelectCard = (index: number) => {
    setSelectedIndex(index);
    setIsFlipped(false);
  };

  return (
    <div className="space-y-7 pb-8">
      {/* Deck summary strip + launch review */}
      <MagicCard className="p-5">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-4">
            <ProgressRing
              value={mastery}
              size={56}
              tone={mastery >= 75 ? "success" : "accent"}
            />
            <div>
              <h2 className="font-display text-xl font-semibold text-ink">
                {language === "fil" ? "Mga Flashcard" : "Flashcards"}
              </h2>
              <p className="mt-0.5 text-sm text-ink-secondary tabular-nums">
                <NumberTicker value={dueCount} /> due now ·{" "}
                {flashcards.length} total cards · {mastery}% mastery
              </p>
            </div>
          </div>

          <Link href={`/lessons/${lessonId}/review`}>
            <ShimmerButton size="md" className="w-full sm:w-auto">
              <Play className="h-4 w-4 fill-current" />
              <span>
                {dueCount > 0
                  ? `Review ${dueCount} due flashcard${dueCount === 1 ? "" : "s"}`
                  : "Practice all flashcards"}
              </span>
            </ShimmerButton>
          </Link>
        </div>
      </MagicCard>

      {/* Interactive quick-flip card stage */}
      <div className="space-y-3">
        <div className="flex items-center justify-between text-xs text-ink-muted">
          <span className="font-mono tabular-nums">
            Card {safeIndex + 1} of {flashcards.length}
          </span>
          <span className="inline-flex items-center gap-1.5">
            <RotateCw className="h-3.5 w-3.5" />
            Click card to flip
          </span>
        </div>

        <SpringCard
          isFlipped={isFlipped}
          onFlip={() => setIsFlipped((prev) => !prev)}
          className="h-[260px] sm:h-[280px]"
          front={
            <div className="flex h-full flex-col justify-between p-6 sm:p-7 paper-rule">
              <div className="flex items-center justify-between">
                <Badge variant="default">
                  {getCardStateLabel(activeCard.state)}
                </Badge>
                <span className="font-mono text-[11px] text-ink-muted">
                  QUESTION
                </span>
              </div>
              <p className="font-display text-xl sm:text-2xl leading-snug text-ink">
                {activeCard.front}
              </p>
              <div className="flex items-center justify-between text-xs text-ink-muted">
                <span>Tap to reveal answer</span>
                <span className="font-mono">
                  {activeCard.reps > 0 ? `${activeCard.reps} reviews` : "Unseen"}
                </span>
              </div>
            </div>
          }
          back={
            <div className="flex h-full flex-col justify-between bg-accent-soft/25 p-6 sm:p-7">
              <div className="flex items-center justify-between">
                <Badge variant="accent">Answer</Badge>
                <div className="flex items-center gap-1">
                  {activeCard.sourceIds.map((sid) => (
                    <CitationPill
                      key={sid}
                      sourceId={sid}
                      active={activeSourceId === sid}
                      onSelect={onJumpToSource}
                    />
                  ))}
                </div>
              </div>
              <p className="text-[15px] sm:text-base leading-relaxed text-ink whitespace-pre-line">
                {activeCard.back}
              </p>
              <div className="flex items-center justify-between text-xs text-ink-muted">
                <span>Click citations to check the source passage</span>
                <span>Tap to flip back</span>
              </div>
            </div>
          }
        />

        <div className="flex items-center justify-between pt-1">
          <Button
            variant="outline"
            size="sm"
            disabled={safeIndex === 0}
            onClick={() => handleSelectCard(safeIndex - 1)}
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Previous
          </Button>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => setIsFlipped((f) => !f)}
          >
            <RotateCw className="h-3.5 w-3.5" />
            {isFlipped ? "Show question" : "Flip card"}
          </Button>
          <Button
            variant="outline"
            size="sm"
            disabled={safeIndex === flashcards.length - 1}
            onClick={() => handleSelectCard(safeIndex + 1)}
          >
            Next
            <ArrowRight className="h-3.5 w-3.5" />
          </Button>
        </div>
      </div>

      {/* Compact all-cards list */}
      <div className="space-y-3">
        <h3 className="font-display text-lg font-semibold text-ink">
          All cards in this deck
        </h3>
        <div className="divide-y divide-border overflow-hidden rounded-2xl border border-border bg-surface">
          {flashcards.map((card, idx) => {
            const isSelected = idx === safeIndex;
            const due = isCardDue(card);
            return (
              <div
                key={card.id}
                onClick={() => handleSelectCard(idx)}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    handleSelectCard(idx);
                  }
                }}
                className={`flex flex-col gap-2 p-4 transition-colors cursor-pointer sm:flex-row sm:items-start sm:justify-between ${
                  isSelected
                    ? "bg-accent-soft/45"
                    : "hover:bg-surface-subtle/60"
                }`}
              >
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-[11px] text-ink-muted tabular-nums">
                      #{idx + 1}
                    </span>
                    <p className="text-sm font-medium text-ink">{card.front}</p>
                  </div>
                  <p className="text-xs leading-relaxed text-ink-secondary line-clamp-2">
                    {card.back}
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-1.5">
                  {card.sourceIds.map((sid) => (
                    <CitationPill
                      key={sid}
                      sourceId={sid}
                      active={activeSourceId === sid}
                      onSelect={onJumpToSource}
                    />
                  ))}
                  <Badge variant={due ? "highlight" : "success"}>
                    {due ? "Due" : getCardStateLabel(card.state)}
                  </Badge>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
