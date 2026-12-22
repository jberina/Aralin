"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ArrowRight, Download, Loader2, Plus, Search, X } from "lucide-react";
import type { Flashcard, LanguageCode, Lesson } from "@/lib/db/types";
import { deleteLesson, listLessonsWithStats } from "@/lib/db/repository";
import { downloadAllSummariesPdf } from "@/lib/export/summary-pdf";
import { computeMasteryPercent, isCardDue } from "@/lib/fsrs/scheduler";
import { PageTransition } from "@/components/motion/page-transition";
import { SegmentedControl } from "@/components/motion/segmented-control";
import { DueBanner } from "@/components/dashboard/due-banner";
import { LessonCard } from "@/components/dashboard/lesson-card";
import { BlurFade } from "@/components/ui/blur-fade";
import { BorderBeam } from "@/components/ui/border-beam";
import { DotPattern } from "@/components/ui/dot-pattern";
import { MagicCard } from "@/components/ui/magic-card";
import { ShimmerButton } from "@/components/ui/shimmer-button";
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
        title: "Study book PDF downloaded",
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
    <PageTransition className="mx-auto max-w-6xl space-y-6 px-4 py-6 sm:px-6 sm:py-9">
      {/* Study Room Editorial Header Banner */}
      <BlurFade>
        <section className="relative overflow-hidden rounded-3xl border border-border bg-white/80 p-6 sm:p-8 paper-shadow">
          <DotPattern
            width={22}
            height={22}
            cr={1.05}
            className="opacity-45 [mask-image:radial-gradient(520px_circle_at_85%_15%,white,transparent)]"
          />

          <div className="relative z-10 flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
            <div className="space-y-2">
              <div className="inline-flex items-center gap-2 font-mono text-[11px] font-semibold uppercase tracking-[0.16em] text-ink-muted">
                <span className="h-1.5 w-1.5 rounded-full bg-accent" />
                <span>Study Room · My Library</span>
              </div>
              <h1 className="font-editorial text-3xl sm:text-[42px] font-semibold leading-[1.02] tracking-[-0.035em] text-ink">
                Your Study Shelf
              </h1>
              <p className="max-w-[52ch] text-sm text-ink-secondary leading-relaxed">
                Every cited summary, flashcard deck, and practice quiz stored on
                this device, ready offline and printable as an A4 study book.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              {hasSummaries && (
                <Button
                  variant="secondary"
                  size="md"
                  disabled={exportingAll}
                  onClick={() => void handleExportAllPdf()}
                  className="rounded-full bg-white/90 hover:bg-[#141414] hover:text-[#f4f1ea] hover:border-[#141414]"
                >
                  {exportingAll ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Download className="h-4 w-4" />
                  )}
                  <span>Export study book (PDF)</span>
                </Button>
              )}
              <Link href="/new">
                <ShimmerButton size="md" className="rounded-full px-5">
                  <Plus className="h-4 w-4" />
                  <span>New lesson</span>
                  <ArrowRight className="h-3.5 w-3.5 transition-transform duration-200 group-hover:-rotate-45" />
                </ShimmerButton>
              </Link>
            </div>
          </div>
        </section>
      </BlurFade>

      {!loading && rows.length > 0 && (
        <BlurFade delay={0.06}>
          <DueBanner
            totalLessons={rows.length}
            totalDue={overview.totalDue}
            totalCards={overview.totalCards}
            overallMastery={overview.overallMastery}
            nextDueLessonId={overview.nextDueLessonId}
            nextDueLessonTitle={overview.nextDueLessonTitle}
          />
        </BlurFade>
      )}

      {/* Frosted Pill Search & Filter Bar (echoes landing aesthetic) */}
      {rows.length > 0 && (
        <BlurFade delay={0.1}>
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="relative flex-1 max-w-md">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted" />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search lessons or summaries..."
                className="w-full rounded-full border border-border bg-white/85 py-2.5 sm:py-2 pl-10 pr-9 text-base sm:text-sm text-ink placeholder:text-ink-muted shadow-[0_6px_20px_-14px_rgba(20,20,20,0.22)] backdrop-blur-sm focus:border-[#141414]/40 focus:bg-white focus:outline-none"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => setQuery("")}
                  aria-label="Clear search"
                  className="absolute right-3 top-1/2 -translate-y-1/2 rounded-full p-0.5 text-ink-muted hover:text-ink cursor-pointer"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>

            <div className="flex items-center gap-3">
              <span className="hidden sm:inline-block font-mono text-xs text-ink-muted tabular-nums">
                {filteredRows.length} of {rows.length}
              </span>
              <SegmentedControl
                ariaLabel="Filter lessons by language"
                layoutId="dashboard-lang-filter"
                value={langFilter}
                onChange={setLangFilter}
                className="rounded-full"
                options={[
                  { value: "all", label: "All" },
                  { value: "en", label: "English" },
                  { value: "fil", label: "Filipino" },
                ]}
              />
            </div>
          </div>
        </BlurFade>
      )}

      {loading ? (
        <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
          {[1, 2, 3].map((n) => (
            <div
              key={n}
              className="h-56 animate-pulse rounded-2xl border border-border bg-white/60"
            />
          ))}
        </div>
      ) : filteredRows.length === 0 ? (
        <BlurFade delay={0.08}>
          <MagicCard className="relative overflow-hidden bg-white/85 p-10 sm:p-14 text-center">
            {rows.length === 0 && <BorderBeam duration={9} />}
            <DotPattern
              width={22}
              height={22}
              cr={1}
              className="opacity-35 [mask-image:radial-gradient(360px_circle_at_center,white,transparent)]"
            />

            <div className="relative z-10 flex flex-col items-center">
              {/* Decorative mini Swiss hardcover book trio inspired by landing orbit */}
              <div
                aria-hidden="true"
                className="mb-6 flex items-end justify-center gap-2"
              >
                <span className="h-14 w-10 -rotate-12 rounded-[2px_4px_4px_2px] border border-black/15 bg-[#1f4a3a] shadow-[inset_4px_0_0_rgba(0,0,0,0.2),0_10px_20px_-8px_rgba(20,20,20,0.3)]" />
                <span className="h-16 w-11 -translate-y-1 rounded-[2px_4px_4px_2px] border border-black/15 bg-[#f26b1d] shadow-[inset_4px_0_0_rgba(0,0,0,0.18),0_12px_22px_-8px_rgba(20,20,20,0.34)]" />
                <span className="h-14 w-10 rotate-12 rounded-[2px_4px_4px_2px] border border-black/15 bg-[#1d4fd6] shadow-[inset_4px_0_0_rgba(0,0,0,0.2),0_10px_20px_-8px_rgba(20,20,20,0.3)]" />
              </div>

              <h2 className="font-editorial text-2xl sm:text-3xl font-semibold tracking-[-0.03em] text-ink">
                {rows.length === 0
                  ? "Your study shelf is open"
                  : "No matching lessons"}
              </h2>
              <p className="mx-auto mt-2 max-w-md text-sm text-ink-secondary leading-relaxed">
                {rows.length === 0
                  ? "Upload a PDF, TXT, or Markdown handout, or paste lecture notes to bind your first cited summary, flashcard deck, and quiz."
                  : "Clear your search or switch the language filter to see your saved lessons."}
              </p>

              <div className="mt-6 flex flex-wrap items-center justify-center gap-2.5">
                {rows.length > 0 ? (
                  <Button
                    variant="secondary"
                    size="md"
                    className="rounded-full"
                    onClick={() => {
                      setQuery("");
                      setLangFilter("all");
                    }}
                  >
                    Reset filters
                  </Button>
                ) : (
                  <Link href="/new">
                    <ShimmerButton size="lg" className="rounded-full px-6">
                      <Plus className="h-4 w-4" />
                      <span>Create your first lesson</span>
                      <ArrowRight className="h-4 w-4 transition-transform duration-200 group-hover:-rotate-45" />
                    </ShimmerButton>
                  </Link>
                )}
              </div>
            </div>
          </MagicCard>
        </BlurFade>
      ) : (
        <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
          {filteredRows.map((row, idx) => (
            <BlurFade key={row.lesson.id} delay={Math.min(idx * 0.04, 0.24)}>
              <LessonCard
                lesson={row.lesson}
                orderIndex={idx}
                flashcards={row.flashcards}
                questionCount={row.questionCount}
                onDelete={handleDelete}
              />
            </BlurFade>
          ))}
        </div>
      )}
    </PageTransition>
  );
}
