"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { BookOpen, Download, Loader2, Plus, Search } from "lucide-react";
import type { Flashcard, LanguageCode, Lesson } from "@/lib/db/types";
import { deleteLesson, listLessonsWithStats } from "@/lib/db/repository";
import { downloadAllSummariesPdf } from "@/lib/export/summary-pdf";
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
  const [exportingAll, setExportingAll] = useState(false);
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

  const handleExportAllPdf = async () => {
    setExportingAll(true);
    try {
      const result = await downloadAllSummariesPdf(rows.map((r) => r.lesson));
      toast({
        title: "All-topics summary PDF downloaded",
        description: `Compiled ${result.topicCount} topic${result.topicCount === 1 ? "" : "s"} (${result.pageCount} pages).`,
        tone: "success",
      });
    } catch (err) {
      toast({
        title: "PDF export failed",
        description:
          err instanceof Error
            ? err.message
            : "Could not compile summaries PDF.",
        tone: "error",
      });
    } finally {
      setExportingAll(false);
    }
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

  const hasSummaries = rows.some((r) => r.lesson.summary !== null);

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

        <div className="flex flex-wrap items-center gap-2">
          {hasSummaries && (
            <Button
              variant="secondary"
              size="md"
              disabled={exportingAll}
              onClick={() => void handleExportAllPdf()}
            >
              {exportingAll ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Download className="h-4 w-4" />
              )}
              <span>Export all summaries (PDF)</span>
            </Button>
          )}
          <Link href="/new">
            <Button size="md">
              <Plus className="h-4 w-4" />
              <span>New lesson</span>
            </Button>
          </Link>
        </div>
      </div>

      {!loading && rows.length > 0 && (
        <DueBanner
          totalDue={overview.totalDue}
          totalCards={overview.totalCards}
          overallMastery={overview.overallMastery}
          nextDueLessonId={overview.nextDueLessonId}
          nextDueLessonTitle={overview.nextDueLessonTitle}
        />
      )}

      {rows.length > 0 && (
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
      )}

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
        <div className="rounded-2xl border border-dashed border-border bg-surface p-10 sm:p-14 text-center">
          <BookOpen className="mx-auto h-8 w-8 text-accent" />
          <h2 className="mt-3 font-display text-2xl font-semibold text-ink">
            {rows.length === 0
              ? "Your study library is empty"
              : "No matching lessons"}
          </h2>
          <p className="mx-auto mt-2 max-w-md text-sm text-ink-secondary leading-relaxed">
            {rows.length === 0
              ? "Upload a PDF, TXT, or Markdown handout, or paste lecture notes to create your first cited summary, flashcard deck, and quiz."
              : "Clear your search or switch the language filter."}
          </p>
          <div className="mt-6 flex justify-center">
            <Link href="/new">
              <Button size="md">
                <Plus className="h-4 w-4" />
                <span>Create your first lesson</span>
              </Button>
            </Link>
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
