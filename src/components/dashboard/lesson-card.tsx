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

interface LessonCardProps {
  lesson: Lesson;
  flashcards: Flashcard[];
  questionCount: number;
  onDelete: (lessonId: string) => Promise<void>;
}

export function LessonCard({
  lesson,
  flashcards,
  questionCount,
  onDelete,
}: LessonCardProps) {
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const dueCount = flashcards.filter((c) => isCardDue(c)).length;
  const mastery = computeMasteryPercent(flashcards);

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
      <MagicCard className="p-5">
        <article className="flex h-full flex-col justify-between">
          <div>
            <div className="flex items-start justify-between gap-3">
              <div className="flex flex-wrap items-center gap-1.5">
                <Badge variant={lesson.language === "fil" ? "accent" : "default"}>
                  {lesson.language === "fil" ? "FIL" : "EN"}
                </Badge>
                {lesson.isSample ? (
                  <Badge variant="success">Sample</Badge>
                ) : (
                  <Badge
                    variant="outline"
                    className="uppercase font-mono text-[10px]"
                  >
                    {lesson.sourceType}
                  </Badge>
                )}
                {dueCount > 0 && (
                  <Badge variant="highlight" className="tabular-nums">
                    {dueCount} due
                  </Badge>
                )}
              </div>

              <ProgressRing
                value={mastery}
                size={44}
                strokeWidth={4}
                tone={mastery >= 75 ? "success" : "accent"}
              />
            </div>

            <Link
              href={`/lessons/${lesson.id}`}
              className="mt-3.5 block focus-visible:rounded-md"
            >
              <h3 className="font-display text-xl font-semibold leading-snug text-ink transition-colors group-hover:text-accent">
                {lesson.title}
              </h3>
              {lesson.summary?.tldr && (
                <p className="mt-1.5 text-xs leading-relaxed text-ink-secondary line-clamp-2">
                  {lesson.summary.tldr}
                </p>
              )}
            </Link>
          </div>

          <div className="mt-5 space-y-3 border-t border-border pt-3.5">
            <div className="flex items-center justify-between text-[11px] font-mono text-ink-muted tabular-nums">
              <span>
                {lesson.rawChunks.length} sections · {flashcards.length} cards ·{" "}
                {questionCount} quiz
              </span>
              <button
                type="button"
                onClick={() => setConfirmOpen(true)}
                aria-label={`Delete ${lesson.title}`}
                className="rounded-md p-1 text-ink-muted hover:bg-danger-soft hover:text-danger transition-colors cursor-pointer"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </div>

            <div className="flex items-center gap-2">
              <Link href={`/lessons/${lesson.id}`} className="flex-1">
                <Button variant="secondary" size="sm" className="w-full">
                  <span>Study</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </Button>
              </Link>
              {flashcards.length > 0 && (
                <Link href={`/lessons/${lesson.id}/review`}>
                  <Button
                    variant={dueCount > 0 ? "primary" : "outline"}
                    size="sm"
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
              onClick={() => setConfirmOpen(false)}
            >
              Cancel
            </Button>
            <Button
              variant="danger"
              size="sm"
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
