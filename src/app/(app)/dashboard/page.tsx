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
import { SegmentedControl } from "@/components/motion/segmented-control";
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
      description: "Deleted from this browser.",
    });
  };

  const handleRestoreSamples = async () => {
    await ensureSampleLessonsSeeded(true);
    await refresh();
    toast({
      title: "Sample lessons restored",
      description: "Both English and Filipino sample lessons are back in your library.",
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
            Study library
          </h1>
          <p className="mt-1 text-sm text-ink-secondary">
            Saved on this device and available offline.
          </p>
        </div>

        <Link href="/new">
          <Button size="md">
            <Plus className="h-4 w-4" />
            <span>New lesson</span>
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
            className="w-full rounded-xl border border-border bg-surface py-2.5 sm:py-2 pl-9 pr-3 text-base sm:text-sm text-ink placeholder:text-ink-muted focus:border-accent focus:outline-none"
          />
        </div>

        <SegmentedControl
          ariaLabel="Filter lessons by language"
          layoutId="dashboard-lang-filter"
          value={langFilter}
          onChange={setLangFilter}
          options={[
            { value: "all", label: "All" },
            { value: "en", label: "English" },
            { value: "fil", label: "Filipino" },
          ]}
        />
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
              ? "Upload a PDF, Markdown file, or pasted notes, or reload the English and Filipino sample lessons."
              : "Clear your search or switch the language filter."}
          </p>
          <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
            <Link href="/new">
              <Button size="sm">
                <Plus className="h-4 w-4" />
                <span>Create lesson</span>
              </Button>
            </Link>
            {rows.length === 0 && (
              <Button
                variant="outline"
                size="sm"
                onClick={() => void handleRestoreSamples()}
              >
                <RotateCcw className="h-4 w-4" />
                <span>Restore sample lessons</span>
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
