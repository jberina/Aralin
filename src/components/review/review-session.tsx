"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { AnimatePresence, motion } from "motion/react";
import { ArrowLeft, BookOpen, Keyboard, RotateCw, X } from "lucide-react";
import type { Flashcard, Lesson } from "@/lib/db/types";
import {
  ensureSampleLessonsSeeded,
  getLessonBundle,
  recordFlashcardReview,
} from "@/lib/db/repository";
import {
  getCardStateLabel,
  isCardDue,
  previewReviewIntervals,
  type StudyRating,
} from "@/lib/fsrs/scheduler";
import { SpringCard } from "@/components/motion/spring-card";
import { SwipeDeck } from "@/components/motion/swipe-deck";
import { PageTransition } from "@/components/motion/page-transition";
import { CitationPill } from "@/components/workspace/citation-pill";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  SessionSummary,
  type CompletedReviewItem,
} from "./session-summary";

interface ReviewSessionProps {
  lessonId: string;
}

export function ReviewSession({ lessonId }: ReviewSessionProps) {
  const [loading, setLoading] = useState(true);
  const [lesson, setLesson] = useState<Lesson | null>(null);
  const [allCards, setAllCards] = useState<Flashcard[]>([]);
  const [queue, setQueue] = useState<Flashcard[]>([]);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [isFlipped, setIsFlipped] = useState(false);
  const [exitDirection, setExitDirection] = useState<
    "left" | "right" | "up" | null
  >(null);
  const [busy, setBusy] = useState(false);
  const [completed, setCompleted] = useState<CompletedReviewItem[]>([]);
  const [activeChunkId, setActiveChunkId] = useState<string | null>(null);

  const loadDeck = useCallback(
    async (practiceAll = false) => {
      setLoading(true);
      try {
        await ensureSampleLessonsSeeded();
        const bundle = await getLessonBundle(lessonId);
        setLesson(bundle.lesson ?? null);
        setAllCards(bundle.flashcards);

        const now = new Date();
        const dueCards = bundle.flashcards.filter((c) => isCardDue(c, now));
        const sessionQueue =
          !practiceAll && dueCards.length > 0 ? dueCards : bundle.flashcards;

        setQueue(sessionQueue);
        setCurrentIndex(0);
        setIsFlipped(false);
        setCompleted([]);
        setActiveChunkId(null);
      } finally {
        setLoading(false);
      }
    },
    [lessonId]
  );

  useEffect(() => {
    void loadDeck(false);
  }, [loadDeck]);

  const currentCard = queue[currentIndex];
  const nextCard = queue[currentIndex + 1];
  const isDone = !loading && queue.length > 0 && currentIndex >= queue.length;

  const intervalPreviews = useMemo(() => {
    if (!currentCard) return [];
    return previewReviewIntervals(currentCard);
  }, [currentCard]);

  const activeSourceChunk = useMemo(() => {
    if (!activeChunkId || !lesson) return null;
    return lesson.rawChunks.find((c) => c.id === activeChunkId) ?? null;
  }, [activeChunkId, lesson]);

  const handleRate = useCallback(
    async (rating: StudyRating) => {
      if (!currentCard || busy) return;
      setBusy(true);
      setActiveChunkId(null);
      setExitDirection(
        rating === 1 ? "left" : rating === 2 ? "up" : "right"
      );

      try {
        const { updatedCard } = await recordFlashcardReview(currentCard, rating);
        setCompleted((prev) => [
          ...prev,
          { card: updatedCard, rating, nextDue: updatedCard.due },
        ]);
        setAllCards((prev) =>
          prev.map((c) => (c.id === updatedCard.id ? updatedCard : c))
        );
        setIsFlipped(false);
        setCurrentIndex((idx) => idx + 1);
      } finally {
        setBusy(false);
      }
    },
    [busy, currentCard]
  );

  // Keyboard shortcuts: Space to flip, 1-4 to rate when flipped
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (isDone || loading || !currentCard) return;
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.isContentEditable)
      ) {
        return;
      }

      if (e.code === "Space") {
        e.preventDefault();
        setIsFlipped((prev) => !prev);
      } else if (isFlipped && ["1", "2", "3", "4"].includes(e.key)) {
        e.preventDefault();
        void handleRate(Number(e.key) as StudyRating);
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [currentCard, handleRate, isDone, isFlipped, loading]);

  if (loading) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-14">
        <div className="h-[360px] animate-pulse rounded-2xl bg-surface-subtle" />
      </div>
    );
  }

  if (!lesson || allCards.length === 0) {
    return (
      <div className="mx-auto max-w-xl px-4 py-20 text-center">
        <BookOpen className="mx-auto h-9 w-9 text-ink-muted" />
        <h1 className="mt-4 font-display text-3xl font-semibold text-ink">
          No flashcards available
        </h1>
        <p className="mt-2 text-sm text-ink-secondary">
          This lesson has no flashcards saved locally yet.
        </p>
        <div className="mt-6 flex justify-center gap-3">
          <Link href="/dashboard">
            <Button>Back to Library</Button>
          </Link>
        </div>
      </div>
    );
  }

  if (isDone) {
    return (
      <PageTransition className="px-4 sm:px-6">
        <SessionSummary
          lessonId={lesson.id}
          lessonTitle={lesson.title}
          results={completed}
          onPracticeAgain={() => void loadDeck(true)}
        />
      </PageTransition>
    );
  }

  const progressPct = Math.round((currentIndex / queue.length) * 100);

  return (
    <PageTransition className="mx-auto max-w-3xl px-4 py-6 sm:px-6 sm:py-8">
      {/* Compact Distraction-Free Header */}
      <div className="flex items-center justify-between gap-4">
        <Link
          href={`/lessons/${lesson.id}`}
          className="inline-flex items-center gap-1.5 text-sm font-medium text-ink-secondary hover:text-ink transition-colors"
        >
          <ArrowLeft className="h-4 w-4" />
          <span className="truncate max-w-[220px] sm:max-w-xs">
            {lesson.title}
          </span>
        </Link>

        <div className="flex items-center gap-2.5 text-xs text-ink-muted">
          <span className="hidden sm:inline-flex items-center gap-1">
            <Keyboard className="h-3.5 w-3.5" />
            <span>Space to flip, 1 to 4 to rate</span>
          </span>
          <Badge variant="default" className="font-mono tabular-nums">
            {currentIndex + 1} / {queue.length}
          </Badge>
        </div>
      </div>

      {/* Progress Track */}
      <div className="mt-4 h-1.5 w-full overflow-hidden rounded-full bg-surface-muted">
        <motion.div
          className="h-full rounded-full bg-accent"
          initial={false}
          animate={{ width: `${progressPct}%` }}
          transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
        />
      </div>

      {/* Interactive Swipe + 3D Spring Flip Stage */}
      <div className="mt-7">
        <SwipeDeck
          currentItem={currentCard}
          nextItem={nextCard}
          exitDirection={exitDirection}
          canSwipe={isFlipped && !busy}
          onSwipeRate={(rating) => void handleRate(rating)}
          renderPeek={(peekCard) => (
            <div className="flex h-[310px] sm:h-[370px] flex-col justify-between p-5 sm:p-7 opacity-60">
              <Badge variant="default">{getCardStateLabel(peekCard.state)}</Badge>
              <p className="font-display text-xl sm:text-2xl leading-snug text-ink line-clamp-3">
                {peekCard.front}
              </p>
              <span className="text-xs text-ink-muted">Up next</span>
            </div>
          )}
          renderCurrent={(card) => (
            <SpringCard
              isFlipped={isFlipped}
              onFlip={() => setIsFlipped((f) => !f)}
              enableHoverTilt={!isFlipped}
              className="h-[310px] sm:h-[370px]"
              front={
                <div className="flex h-full flex-col justify-between p-5 sm:p-9 paper-rule">
                  <div className="flex items-center justify-between gap-2">
                    <Badge variant="default">
                      {getCardStateLabel(card.state)}
                    </Badge>
                    <span className="font-mono text-[11px] text-ink-muted">
                      FLASHCARD
                    </span>
                  </div>

                  <div className="overflow-y-auto py-2">
                    <p className="font-display text-xl sm:text-[28px] leading-[1.34] text-ink">
                      {card.front}
                    </p>
                  </div>

                  <div className="flex items-center justify-between text-xs text-ink-muted">
                    <span className="inline-flex items-center gap-1.5">
                      <RotateCw className="h-3.5 w-3.5 text-accent shrink-0" />
                      <span className="sm:hidden">Tap card to reveal answer</span>
                      <span className="hidden sm:inline">
                        Click or press Space to reveal answer
                      </span>
                    </span>
                    <span className="font-mono tabular-nums shrink-0">
                      {card.reps} reps
                    </span>
                  </div>
                </div>
              }
              back={
                <div className="flex h-full flex-col justify-between bg-accent-soft/20 p-5 sm:p-9">
                  <div className="flex items-center justify-between gap-2">
                    <Badge variant="accent">Answer</Badge>
                    <div className="flex flex-wrap items-center gap-1.5">
                      {card.sourceIds.map((sid) => (
                        <CitationPill
                          key={sid}
                          sourceId={sid}
                          active={activeChunkId === sid}
                          onSelect={(id) =>
                            setActiveChunkId((curr) => (curr === id ? null : id))
                          }
                        />
                      ))}
                    </div>
                  </div>

                  <div className="overflow-y-auto py-2">
                    <p className="text-[15px] sm:text-lg leading-[1.68] text-ink whitespace-pre-line">
                      {card.back}
                    </p>
                  </div>

                  <div className="flex items-center justify-between text-xs text-ink-muted">
                    <span className="sm:hidden">Swipe left (Again) or right (Good)</span>
                    <span className="hidden sm:inline">
                      Swipe left (Again), swipe right (Good), or press 1 to 4
                    </span>
                    <span className="shrink-0">Tap to flip</span>
                  </div>
                </div>
              }
            />
          )}
        />
      </div>

      {/* Inline Source Verification Callout when clicking [s#] */}
      <AnimatePresence initial={false}>
        {activeSourceChunk && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
            className="mx-auto mt-4 max-w-2xl overflow-hidden"
          >
            <div className="rounded-xl border border-highlight/40 bg-highlight-soft/60 p-4">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="rounded bg-highlight px-1.5 py-0.5 font-mono text-[11px] font-semibold text-white">
                    {activeSourceChunk.id}
                  </span>
                  {activeSourceChunk.heading && (
                    <span className="text-xs font-semibold text-ink">
                      {activeSourceChunk.heading}
                    </span>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => setActiveChunkId(null)}
                  className="rounded p-1 text-ink-muted hover:text-ink cursor-pointer"
                  aria-label="Close source passage"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
              <p className="mt-2 text-xs leading-relaxed text-ink-secondary">
                {activeSourceChunk.text}
              </p>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Rating Controls */}
      <div className="mx-auto mt-6 max-w-2xl">
        {!isFlipped ? (
          <Button
            size="lg"
            className="w-full min-h-[50px] rounded-xl"
            onClick={() => setIsFlipped(true)}
          >
            <span>Show answer</span>
            <kbd className="hidden sm:inline-block ml-1 rounded border border-white/30 bg-white/15 px-1.5 py-0.5 font-mono text-[11px]">
              Space
            </kbd>
          </Button>
        ) : (
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
            {intervalPreviews.map((option) => {
              const styleByRating: Record<StudyRating, string> = {
                1: "border-danger-border bg-danger-soft/75 text-danger hover:bg-danger-soft",
                2: "border-highlight/35 bg-highlight-soft/75 text-highlight hover:bg-highlight-soft",
                3: "border-success-border bg-success-soft/75 text-success hover:bg-success-soft",
                4: "border-accent-border bg-accent-soft/85 text-accent-ink hover:bg-accent-soft",
              };

              return (
                <motion.button
                  key={option.rating}
                  type="button"
                  disabled={busy}
                  whileTap={{ scale: 0.96 }}
                  onClick={() => void handleRate(option.rating)}
                  className={`flex min-h-[60px] flex-col items-center justify-center rounded-xl border px-3 py-3 transition-colors cursor-pointer touch-manipulation disabled:opacity-50 ${styleByRating[option.rating]}`}
                >
                  <div className="flex items-center gap-1.5">
                    <span className="text-sm font-semibold">{option.label}</span>
                    <kbd className="hidden sm:inline-block rounded border border-current/25 px-1 py-0.5 font-mono text-[10px] leading-none opacity-80">
                      {option.keyHint}
                    </kbd>
                  </div>
                  <span className="mt-1 font-mono text-xs opacity-85 tabular-nums">
                    {option.intervalText}
                  </span>
                </motion.button>
              );
            })}
          </div>
        )}
      </div>
    </PageTransition>
  );
}
