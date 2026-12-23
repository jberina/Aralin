"use client";

import React, { useState } from "react";
import Link from "next/link";
import { ArrowRight, Play, Trash2 } from "lucide-react";
import type { Flashcard, Lesson } from "@/lib/db/types";
import { computeMasteryPercent, isCardDue } from "@/lib/fsrs/scheduler";
import { ProgressRing } from "@/components/motion/progress-ring";
import { MagicCard } from "@/components/ui/magic-card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent } from "@/components/ui/dialog";

// Curated Swiss hardcover spine palette harmonized with the Study Room landing page
const SPINE_SWATCHES = [
  "#b84a27", // terracotta
  "#1f4a3a", // forest cloth
  "#1d4fd6", // cobalt
  "#c97a1d", // ochre
  "#141414", // editorial ink
  "#8f361a", // sienna
] as const;

function pickSpineColor(lesson: Lesson, orderIndex: number): string {
  if (lesson.language === "fil") {
    return orderIndex % 2 === 0 ? "#f26b1d" : "#b84a27";
  }
  return SPINE_SWATCHES[orderIndex % SPINE_SWATCHES.length];
}

interface LessonCardProps {
  lesson: Lesson;
  orderIndex: number;
  flashcards: Flashcard[];
  questionCount: number;
  onDelete: (lessonId: string) => Promise<void>;
}

export function LessonCard({
  lesson,
  orderIndex,
  flashcards,
  questionCount,
  onDelete,
}: LessonCardProps) {
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const dueCount = flashcards.filter((c) => isCardDue(c)).length;
  const mastery = computeMasteryPercent(flashcards);
  const spineColor = pickSpineColor(lesson, orderIndex);
  const catalogNum = String(orderIndex + 1).padStart(2, "0");

  const handleConfirmDelete = async () => {
    setDeleting(true);
    try {
      await onDelete(lesson.id);
      setConfirmOpen(false);
    } finally {
      setDeleting(false);
    }
  };

  return (
    <>
      <MagicCard className="bg-white/90 p-0 transition-transform duration-250 hover:-translate-y-0.5">
        <article className="relative flex h-full flex-col justify-between pl-3">
          {/* Hardcover book-spine strip + embossed hinge crease inspired by the 3D landing books */}
          <span
            aria-hidden="true"
            style={{ backgroundColor: spineColor }}
            className="absolute inset-y-0 left-0 w-2"
          />
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-y-0 left-2 w-[3px] bg-gradient-to-r from-black/10 via-white/40 to-transparent"
          />

          <div className="p-5 pb-4">
            <div className="flex items-start justify-between gap-3">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="font-mono text-[11px] font-semibold text-ink-muted">
                  {catalogNum}
                </span>
                <Badge variant={lesson.language === "fil" ? "accent" : "default"}>
                  {lesson.language === "fil" ? "FIL" : "EN"}
                </Badge>
                <Badge
                  variant="outline"
                  className="uppercase font-mono text-[10px]"
                >
                  {lesson.sourceType}
                </Badge>
                {dueCount > 0 && (
                  <Badge variant="highlight" className="tabular-nums">
                    {dueCount} due
                  </Badge>
                )}
              </div>

              <ProgressRing
                value={mastery}
                size={42}
                strokeWidth={4}
                tone={mastery >= 75 ? "success" : "accent"}
              />
            </div>

            <Link
              href={`/lessons/${lesson.id}`}
              className="mt-3.5 block focus-visible:rounded-md"
            >
              <h3 className="font-editorial text-[21px] font-semibold leading-tight tracking-[-0.025em] text-ink transition-colors group-hover:text-accent break-words [overflow-wrap:anywhere]">
                {lesson.title}
              </h3>
              {lesson.summary?.tldr && (
                <p className="mt-2 text-xs leading-relaxed text-ink-secondary line-clamp-2">
                  {lesson.summary.tldr}
                </p>
              )}
            </Link>
          </div>

          <div className="mt-auto space-y-3 border-t border-border px-5 py-3.5 bg-surface/55">
            <div className="flex items-center justify-between text-[11px] font-mono text-ink-muted tabular-nums">
              <span>
                {lesson.rawChunks.length} sections · {flashcards.length} cards ·{" "}
                {questionCount} quiz
              </span>
              <button
                type="button"
                onClick={() => setConfirmOpen(true)}
                aria-label={`Delete ${lesson.title}`}
                className="rounded-full p-1.5 text-ink-muted hover:bg-danger-soft hover:text-danger transition-colors cursor-pointer"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </div>

            <div className="flex items-center gap-2">
              <Link href={`/lessons/${lesson.id}`} className="flex-1">
                <Button
                  variant="secondary"
                  size="sm"
                  className="group/btn w-full rounded-full bg-white hover:bg-[#141414] hover:text-[#f4f1ea] hover:border-[#141414]"
                >
                  <span>Open study</span>
                  <ArrowRight className="h-3.5 w-3.5 transition-transform duration-200 group-hover/btn:-rotate-45" />
                </Button>
              </Link>
              {flashcards.length > 0 && (
                <Link href={`/lessons/${lesson.id}/review`}>
                  <Button
                    variant={dueCount > 0 ? "primary" : "outline"}
                    size="sm"
                    className="rounded-full"
                  >
                    <Play className="h-3.5 w-3.5 fill-current" />
                    <span>Review</span>
                  </Button>
                </Link>
              )}
            </div>
          </div>
        </article>
      </MagicCard>

      <Dialog open={confirmOpen} onOpenChange={setConfirmOpen}>
        <DialogContent
          title="Delete this lesson?"
          description={`"${lesson.title}" along with its flashcards, review progress, and quiz attempts will be removed from this browser.`}
        >
          <div className="flex justify-end gap-2">
            <Button
              variant="outline"
              size="sm"
              className="rounded-full"
              onClick={() => setConfirmOpen(false)}
            >
              Cancel
            </Button>
            <Button
              variant="danger"
              size="sm"
              className="rounded-full"
              disabled={deleting}
              onClick={() => void handleConfirmDelete()}
            >
              {deleting ? "Deleting..." : "Delete lesson"}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
