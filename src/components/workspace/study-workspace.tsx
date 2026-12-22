"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { AnimatePresence, motion } from "motion/react";
import {
  ArrowLeft,
  BookOpen,
  ClipboardCheck,
  Download,
  FileText,
  Layers,
  Loader2,
  PanelLeftClose,
  PanelLeftOpen,
  Play,
  X,
} from "lucide-react";
import type {
  Flashcard,
  Lesson,
  QuizAttempt,
  QuizQuestion,
} from "@/lib/db/types";
import { ensureSampleLessonsSeeded, getLessonBundle } from "@/lib/db/repository";
import { downloadSummaryPdf } from "@/lib/export/summary-pdf";
import { isCardDue } from "@/lib/fsrs/scheduler";
import { AnimatedTabs } from "@/components/motion/animated-tabs";
import { PageTransition } from "@/components/motion/page-transition";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { useToast } from "@/components/ui/toast";
import { SourcePane } from "./source-pane";
import { SummaryView } from "./summary-view";
import { FlashcardsView } from "./flashcards-view";
import { QuizView } from "./quiz-view";

type WorkspaceTab = "summary" | "flashcards" | "quiz";

interface StudyWorkspaceProps {
  lessonId: string;
}

export function StudyWorkspace({ lessonId }: StudyWorkspaceProps) {
  const { toast } = useToast();
  const [loading, setLoading] = useState(true);
  const [lesson, setLesson] = useState<Lesson | null>(null);
  const [flashcards, setFlashcards] = useState<Flashcard[]>([]);
  const [quizQuestions, setQuizQuestions] = useState<QuizQuestion[]>([]);
  const [quizAttempts, setQuizAttempts] = useState<QuizAttempt[]>([]);

  const [activeTab, setActiveTab] = useState<WorkspaceTab>("summary");
  const [showDesktopSource, setShowDesktopSource] = useState(true);
  const [mobileSourceOpen, setMobileSourceOpen] = useState(false);

  const [highlightedChunkId, setHighlightedChunkId] = useState<string | null>(
    null
  );
  const [highlightPulseKey, setHighlightPulseKey] = useState(0);
  const [exportingPdf, setExportingPdf] = useState(false);

  useEffect(() => {
    let active = true;
    async function load() {
      setLoading(true);
      try {
        await ensureSampleLessonsSeeded();
        const bundle = await getLessonBundle(lessonId);
        if (!active) return;
        setLesson(bundle.lesson ?? null);
        setFlashcards(bundle.flashcards);
        setQuizQuestions(bundle.quizQuestions);
        setQuizAttempts(bundle.quizAttempts);
      } finally {
        if (active) setLoading(false);
      }
    }
    void load();
    return () => {
      active = false;
    };
  }, [lessonId]);

  const handleJumpToSource = (sourceId: string) => {
    setHighlightedChunkId(sourceId);
    setHighlightPulseKey((k) => k + 1);
    setShowDesktopSource(true);
    if (typeof window !== "undefined" && window.innerWidth < 1024) {
      setMobileSourceOpen(true);
    }
  };

  const handleExportPdf = async () => {
    if (!lesson) return;
    setExportingPdf(true);
    try {
      await downloadSummaryPdf(lesson);
      toast({
        title: "Summary PDF downloaded",
        description: "Formatted A4 study handout saved to your device.",
        tone: "success",
      });
    } catch (err) {
      toast({
        title: "PDF export failed",
        description:
          err instanceof Error ? err.message : "Could not export summary PDF.",
        tone: "error",
      });
    } finally {
      setExportingPdf(false);
    }
  };

  if (loading) {
    return (
      <div className="mx-auto max-w-[1440px] px-4 py-10 sm:px-6">
        <div className="space-y-4">
          <div className="h-8 w-64 animate-pulse rounded-lg bg-surface-subtle" />
          <div className="grid gap-6 lg:grid-cols-[38%_1fr]">
            <div className="h-[520px] animate-pulse rounded-2xl bg-surface-subtle" />
            <div className="h-[520px] animate-pulse rounded-2xl bg-surface-subtle" />
          </div>
        </div>
      </div>
    );
  }

  if (!lesson) {
    return (
      <div className="mx-auto max-w-xl px-4 py-20 text-center">
        <BookOpen className="mx-auto h-9 w-9 text-ink-muted" />
        <h1 className="mt-4 font-display text-3xl font-semibold text-ink">
          Lesson not found locally
        </h1>
        <p className="mt-2 text-sm text-ink-secondary leading-relaxed">
          Lessons live in your browser&apos;s IndexedDB storage. This lesson may have
          been deleted or created on a different device.
        </p>
        <div className="mt-6 flex items-center justify-center gap-3">
          <Link href="/dashboard">
            <Button variant="primary">Open Library</Button>
          </Link>
          <Link href="/new">
            <Button variant="outline">Create New Lesson</Button>
          </Link>
        </div>
      </div>
    );
  }

  const dueCount = flashcards.filter((c) => isCardDue(c)).length;

  return (
    <PageTransition className="mx-auto max-w-[1440px] px-4 py-5 sm:px-6">
      {/* Workspace Header & Toolbar */}
      <div className="flex flex-col gap-4 border-b border-border pb-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="min-w-0 space-y-1.5">
          <div className="flex flex-wrap items-center gap-2 text-xs text-ink-muted">
            <Link
              href="/dashboard"
              className="inline-flex items-center gap-1 hover:text-ink transition-colors"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>Library</span>
            </Link>
            <span>/</span>
            <Badge variant={lesson.language === "fil" ? "accent" : "default"}>
              {lesson.language === "fil" ? "Filipino (FIL)" : "English (EN)"}
            </Badge>
            {lesson.isSample && (
              <Badge variant="success">Sample lesson</Badge>
            )}
          </div>
          <h1 className="font-display text-2xl sm:text-3xl font-semibold tracking-[-0.02em] text-ink truncate">
            {lesson.title}
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Desktop Source Pane toggle */}
          <Button
            variant="outline"
            size="sm"
            onClick={() => setShowDesktopSource((s) => !s)}
            className="hidden lg:inline-flex"
          >
            {showDesktopSource ? (
              <>
                <PanelLeftClose className="h-4 w-4" />
                <span>Hide Source</span>
              </>
            ) : (
              <>
                <PanelLeftOpen className="h-4 w-4" />
                <span>Show Source</span>
              </>
            )}
          </Button>

          {/* Mobile Source Drawer trigger */}
          <Button
            variant="outline"
            size="sm"
            onClick={() => setMobileSourceOpen(true)}
            className="lg:hidden"
          >
            <BookOpen className="h-4 w-4" />
            <span>Source ({lesson.rawChunks.length})</span>
          </Button>

          {lesson.summary && (
            <Button
              variant="secondary"
              size="sm"
              disabled={exportingPdf}
              onClick={() => void handleExportPdf()}
            >
              {exportingPdf ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Download className="h-4 w-4" />
              )}
              <span>Export PDF</span>
            </Button>
          )}

          {flashcards.length > 0 && (
            <Link href={`/lessons/${lesson.id}/review`}>
              <Button size="sm">
                <Play className="h-3.5 w-3.5 fill-current" />
                <span>
                  Review{dueCount > 0 ? ` (${dueCount})` : ""}
                </span>
              </Button>
            </Link>
          )}
        </div>
      </div>

      {/* Split-pane Study Surface (Desktop 38% Source | 62% Study Tabs) */}
      <div
        className={`mt-5 grid gap-6 ${
          showDesktopSource ? "lg:grid-cols-[38%_minmax(0,1fr)]" : "grid-cols-1"
        }`}
      >
        {showDesktopSource && (
          <div className="hidden lg:block lg:sticky lg:top-[76px] lg:h-[calc(100dvh-100px)]">
            <SourcePane
              chunks={lesson.rawChunks}
              highlightedChunkId={highlightedChunkId}
              highlightPulseKey={highlightPulseKey}
              onClearHighlight={() => setHighlightedChunkId(null)}
            />
          </div>
        )}

        <div className="min-w-0">
          <AnimatedTabs<WorkspaceTab>
            activeTab={activeTab}
            onChange={setActiveTab}
            tabs={[
              {
                id: "summary",
                label: "Summary",
                icon: <FileText className="h-4 w-4" />,
              },
              {
                id: "flashcards",
                label: "Flashcards",
                count: flashcards.length,
                icon: <Layers className="h-4 w-4" />,
              },
              {
                id: "quiz",
                label: "Quiz",
                count: quizQuestions.length,
                icon: <ClipboardCheck className="h-4 w-4" />,
              },
            ]}
          />

          <div className="mt-6">
            <AnimatePresence mode="wait" initial={false}>
              <motion.div
                key={activeTab}
                initial={{ opacity: 0.5, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0.4, y: -4 }}
                transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
              >
                {activeTab === "summary" && (
                  <SummaryView
                    summary={lesson.summary}
                    language={lesson.language}
                    activeSourceId={highlightedChunkId}
                    onJumpToSource={handleJumpToSource}
                  />
                )}
                {activeTab === "flashcards" && (
                  <FlashcardsView
                    lessonId={lesson.id}
                    language={lesson.language}
                    flashcards={flashcards}
                    activeSourceId={highlightedChunkId}
                    onJumpToSource={handleJumpToSource}
                  />
                )}
                {activeTab === "quiz" && (
                  <QuizView
                    lessonId={lesson.id}
                    language={lesson.language}
                    isSample={lesson.isSample}
                    chunks={lesson.rawChunks}
                    questions={quizQuestions}
                    attempts={quizAttempts}
                    activeSourceId={highlightedChunkId}
                    onJumpToSource={handleJumpToSource}
                    onAttemptSaved={(attempt) =>
                      setQuizAttempts((prev) => [...prev, attempt])
                    }
                  />
                )}
              </motion.div>
            </AnimatePresence>
          </div>
        </div>
      </div>

      {/* Mobile Source Drawer */}
      <AnimatePresence>
        {mobileSourceOpen && (
          <div className="fixed inset-0 z-50 lg:hidden">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setMobileSourceOpen(false)}
              className="absolute inset-0 bg-ink/45 backdrop-blur-[2px]"
            />
            <motion.div
              initial={{ y: "100%" }}
              animate={{ y: 0 }}
              exit={{ y: "100%" }}
              transition={{ type: "spring", stiffness: 340, damping: 34 }}
              className="absolute inset-x-0 bottom-0 h-[82dvh] rounded-t-3xl border-t border-border bg-bg p-3 pt-2 pb-[max(0.75rem,env(safe-area-inset-bottom))] card-shadow flex flex-col"
            >
              <div className="flex items-center justify-between px-2 pb-2">
                <div className="mx-auto h-1 w-10 rounded-full bg-border-strong" />
                <button
                  type="button"
                  onClick={() => setMobileSourceOpen(false)}
                  aria-label="Close source drawer"
                  className="rounded-lg p-1.5 text-ink-muted hover:bg-surface-subtle hover:text-ink cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <SourcePane
                chunks={lesson.rawChunks}
                highlightedChunkId={highlightedChunkId}
                highlightPulseKey={highlightPulseKey}
                onClearHighlight={() => setHighlightedChunkId(null)}
                className="flex-1"
              />
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </PageTransition>
  );
}
