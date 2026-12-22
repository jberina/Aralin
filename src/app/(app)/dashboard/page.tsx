"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { BookOpen, Plus, RotateCcw, Search } from "lucide-react";
import type { Flashcard, LanguageCode, Lesson } from "@/lib/db/types";
import {
  deleteLesson,
  ensureSampleLessonsSeeded,
  listLessonsWithStats,
} from "@/lib/db/repository";
import { computeMasteryPercent, isCardDue } from "@/lib/fsrs/scheduler";
import { PageTransition } from "@/components/motion/page-transition";
import { DueBanner } from "@/components/dashboard/due-banner";
import { LessonCard } from "@/components/dashboard/lesson-card";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/toast";

interface LessonRow {
  lesson: Lesson;
  flashcards: Flashcard[];
  questionCount: number;
  attemptCount: number;
}

export default function DashboardPage() {
  const { toast } = useToast();
  const [loading, setLoading] = useState(true);
  const [rows, setRows] = useState<LessonRow[]>([]);
  const [query, setQuery] = useState("");
  const [langFilter, setLangFilter] = useState<"all" | LanguageCode>("all");

  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      const data = await listLessonsWithStats();
      setRows(data);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const handleDelete = async (lessonId: string) => {
    await deleteLesson(lessonId);
    setRows((prev) => prev.filter((r) => r.lesson.id !== lessonId));
    toast({
      title: "Lesson removed",
      description: "Deleted from local browser storage.",
    });
  };

  const handleRestoreSamples = async () => {
    await ensureSampleLessonsSeeded(true);
    await refresh();
    toast({
      title: "Sample lessons restored",
      description: "Both English and Filipino demo lessons are back in your library.",
      tone: "success",
    });
  };

  const overview = useMemo(() => {
    const allCards: Flashcard[] = [];
    let totalDue = 0;
    let topDueLesson: { id: string; title: string; due: number } | null = null;

    for (const row of rows) {
      allCards.push(...row.flashcards);
      const due = row.flashcards.filter((c) => isCardDue(c)).length;
      totalDue += due;
      if (due > 0 && (!topDueLesson || due > topDueLesson.due)) {
        topDueLesson = { id: row.lesson.id, title: row.lesson.title, due };
      }
    }

    return {
      totalDue,
      totalCards: allCards.length,
      overallMastery: computeMasteryPercent(allCards),
      nextDueLessonId: topDueLesson?.id ?? null,
      nextDueLessonTitle: topDueLesson?.title ?? null,
    };
  }, [rows]);

  const filteredRows = useMemo(() => {
    const q = query.trim().toLowerCase();
    return rows.filter((row) => {
      if (langFilter !== "all" && row.lesson.language !== langFilter) {
        return false;
      }
      if (!q) return true;
      return (
        row.lesson.title.toLowerCase().includes(q) ||
        row.lesson.summary?.tldr.toLowerCase().includes(q)
      );
    });
  }, [rows, query, langFilter]);

  return (
    <PageTransition className="mx-auto max-w-6xl space-y-7 px-4 py-7 sm:px-6 sm:py-9">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-display text-3xl sm:text-4xl font-semibold tracking-[-0.02em] text-ink">
            Study Library
          </h1>
          <p className="mt-1 text-sm text-ink-secondary">
            Stored locally on this device — zero login, instant access offline.
          </p>
        </div>

        <Link href="/new">
          <Button size="md">
            <Plus className="h-4 w-4" />
            <span>New Lesson</span>
          </Button>
        </Link>
      </div>

      {!loading && (
        <DueBanner
          totalDue={overview.totalDue}
          totalCards={overview.totalCards}
          overallMastery={overview.overallMastery}
          nextDueLessonId={overview.nextDueLessonId}
          nextDueLessonTitle={overview.nextDueLessonTitle}
        />
      )}

      {/* Search & Language Filters */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative flex-1 max-w-md">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search lessons..."
            className="w-full rounded-xl border border-border bg-surface py-2 pl-9 pr-3 text-sm text-ink placeholder:text-ink-muted focus:border-accent focus:outline-none"
          />
        </div>

        <div className="flex items-center gap-2">
          <div className="inline-flex rounded-xl border border-border bg-surface p-0.5">
            {(
              [
                { value: "all", label: "All" },
                { value: "en", label: "English" },
                { value: "fil", label: "Filipino" },
              ] as const
            ).map((opt) => (
              <button
                key={opt.value}
                type="button"
                onClick={() => setLangFilter(opt.value)}
                className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                  langFilter === opt.value
                    ? "bg-accent text-white"
                    : "text-ink-secondary hover:text-ink"
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Lessons Grid */}
      {loading ? (
        <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
          {[1, 2, 3].map((n) => (
            <div
              key={n}
              className="h-56 animate-pulse rounded-2xl bg-surface-subtle"
            />
          ))}
        </div>
      ) : filteredRows.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-border bg-surface p-12 text-center">
          <BookOpen className="mx-auto h-8 w-8 text-ink-muted" />
          <h2 className="mt-3 font-display text-xl font-semibold text-ink">
            {rows.length === 0
              ? "Your study library is empty"
              : "No matching lessons"}
          </h2>
          <p className="mt-1 text-sm text-ink-secondary">
            {rows.length === 0
              ? "Upload a PDF, Markdown, or pasted notes, or reload the built-in English & Filipino sample lessons."
              : "Try clearing your search or switching the language filter."}
          </p>
          <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
            <Link href="/new">
              <Button size="sm">
                <Plus className="h-4 w-4" />
                <span>Create Lesson</span>
              </Button>
            </Link>
            {rows.length === 0 && (
              <Button
                variant="outline"
                size="sm"
                onClick={() => void handleRestoreSamples()}
              >
                <RotateCcw className="h-4 w-4" />
                <span>Restore Sample Lessons</span>
              </Button>
            )}
          </div>
        </div>
      ) : (
        <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
          {filteredRows.map((row) => (
            <LessonCard
              key={row.lesson.id}
              lesson={row.lesson}
              flashcards={row.flashcards}
              questionCount={row.questionCount}
              onDelete={handleDelete}
            />
          ))}
        </div>
      )}
    </PageTransition>
  );
}
