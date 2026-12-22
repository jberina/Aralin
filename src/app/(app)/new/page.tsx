"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  ArrowRight,
  Clock,
  FileUp,
  Languages,
  Sparkles,
  Type,
} from "lucide-react";
import type {
  LanguageCode,
  Lesson,
  LessonSummary,
  QuizQuestion,
  SourceChunk,
  SourceType,
} from "@/lib/db/types";
import { getDefaultLanguage, saveFullLessonBundle } from "@/lib/db/repository";
import { createNewFlashcard } from "@/lib/fsrs/scheduler";
import { countWords, MIN_WORD_COUNT } from "@/lib/ingest/chunker";
import { SAMPLE_LESSON_BUNDLES } from "@/data/sample-lessons";
import { Dropzone } from "@/components/ingest/dropzone";
import { PasteEditor } from "@/components/ingest/paste-editor";
import {
  GenerationStepper,
  type PipelineStage,
} from "@/components/ingest/generation-stepper";
import { PageTransition } from "@/components/motion/page-transition";
import { AnimatedTabs } from "@/components/motion/animated-tabs";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/toast";
import type { QuotaResponse } from "@/components/layout/quota-badge";

type InputMode = "paste" | "upload";

export default function NewLessonPage() {
  const router = useRouter();
  const { toast } = useToast();

  const [mode, setMode] = useState<InputMode>("paste");
  const [title, setTitle] = useState("");
  const [language, setLanguage] = useState<LanguageCode>("en");
  const [pastedText, setPastedText] = useState("");
  const [file, setFile] = useState<File | null>(null);

  const [stage, setStage] = useState<PipelineStage>("idle");
  const [parsedChunkCount, setParsedChunkCount] = useState<number | undefined>();
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [quota, setQuota] = useState<QuotaResponse | null>(null);

  useEffect(() => {
    void getDefaultLanguage().then((lang) => setLanguage(lang));
    void fetch("/api/quota", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: QuotaResponse | null) => {
        if (data) setQuota(data);
      })
      .catch(() => {});
  }, []);

  const isRunning = stage !== "idle";
  const quotaDepleted = quota !== null && quota.remaining === 0;
  const aiUnconfigured = quota !== null && quota.aiConfigured === false;

  const canSubmit =
    !isRunning &&
    !quotaDepleted &&
    (mode === "upload"
      ? file !== null
      : countWords(pastedText) >= MIN_WORD_COUNT);

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSubmit) return;

    setErrorMessage(null);
    setParsedChunkCount(undefined);
    setStage("parsing");

    try {
      // Step 1: Ingest (extract + deterministic chunking + signed single-lesson quota token)
      let ingestRes: Response;
      if (mode === "upload" && file) {
        const fd = new FormData();
        fd.append("file", file);
        if (title.trim()) fd.append("title", title.trim());
        ingestRes = await fetch("/api/ingest", {
          method: "POST",
          body: fd,
        });
      } else {
        ingestRes = await fetch("/api/ingest", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            text: pastedText,
            title: title.trim() || undefined,
          }),
        });
      }

      const ingestData = await ingestRes.json();
      if (!ingestRes.ok) {
        if (ingestData.quota) {
          setQuota((prev) => ({ ...(prev ?? {}), ...ingestData.quota }));
        }
        throw new Error(
          ingestData.error || "Could not process your study notes."
        );
      }

      const {
        title: resolvedTitle,
        sourceType,
        chunks,
        generationToken,
        quota: updatedQuota,
      } = ingestData as {
        title: string;
        sourceType: SourceType;
        chunks: SourceChunk[];
        generationToken: string;
        quota: QuotaResponse;
      };

      setQuota((prev) => ({ ...(prev ?? {}), ...updatedQuota }));
      window.dispatchEvent(new Event("aralin:quota-updated"));
      setParsedChunkCount(chunks.length);

      const lessonId = `lesson-${crypto.randomUUID().slice(0, 12)}`;

      // Step 2: Generate Citation-Linked Summary
      setStage("summary");
      const summaryRes = await fetch("/api/generate/summary", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          generationToken,
          language,
          title: resolvedTitle,
          chunks,
        }),
      });
      const summaryData = await summaryRes.json();
      if (!summaryRes.ok) {
        throw new Error(
          summaryData.error || "Failed to generate citation-linked summary."
        );
      }
      const summary = summaryData.summary as LessonSummary;

      // Step 3: Generate Active-Recall Flashcards
      setStage("flashcards");
      const cardsRes = await fetch("/api/generate/flashcards", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          generationToken,
          language,
          title: resolvedTitle,
          chunks,
        }),
      });
      const cardsData = await cardsRes.json();
      if (!cardsRes.ok) {
        throw new Error(cardsData.error || "Failed to generate flashcards.");
      }
      const rawCards = cardsData.cards as Array<{
        front: string;
        back: string;
        sourceIds: string[];
      }>;

      // Step 4: Generate MCQ + Rubric Short-Answer Quiz
      setStage("quiz");
      const quizRes = await fetch("/api/generate/quiz", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          generationToken,
          lessonId,
          language,
          title: resolvedTitle,
          chunks,
        }),
      });
      const quizData = await quizRes.json();
      if (!quizRes.ok) {
        throw new Error(quizData.error || "Failed to generate quiz items.");
      }
      const quizQuestions = quizData.questions as QuizQuestion[];

      // Step 5: Persist entire bundle locally in IndexedDB via Dexie
      setStage("saving");
      const now = new Date();
      const nowIso = now.toISOString();
      const lesson: Lesson = {
        id: lessonId,
        ownerId: null,
        title: resolvedTitle,
        language,
        sourceType,
        rawChunks: chunks,
        summary,
        createdAt: nowIso,
        updatedAt: nowIso,
      };

      const flashcards = rawCards.map((draft, idx) =>
        createNewFlashcard({
          id: `${lessonId}-fc-${idx + 1}`,
          lessonId,
          front: draft.front,
          back: draft.back,
          sourceIds: draft.sourceIds,
          now,
        })
      );

      await saveFullLessonBundle({
        lesson,
        flashcards,
        quizQuestions,
      });

      toast({
        title: "Lesson ready!",
        description: `Created ${flashcards.length} FSRS flashcards and ${quizQuestions.length} quiz items.`,
        tone: "success",
      });

      router.push(`/lessons/${lessonId}`);
    } catch (err) {
      setStage("idle");
      const message =
        err instanceof Error
          ? err.message
          : "Something went wrong while generating your lesson.";
      setErrorMessage(message);
    }
  };

  return (
    <PageTransition className="mx-auto max-w-3xl px-4 py-7 sm:px-6 sm:py-10">
      <div className="space-y-2">
        <h1 className="font-display text-3xl sm:text-4xl font-semibold tracking-[-0.02em] text-ink">
          New Study Lesson
        </h1>
        <p className="text-sm text-ink-secondary leading-relaxed">
          Upload a PDF, TXT, or Markdown handout — or paste your notes directly.
          Aralin builds a citation-linked summary, FSRS flashcards, and rubric
          quiz saved straight to your device.
        </p>
      </div>

      {/* Quota Exhausted Banner */}
      {quotaDepleted && quota && (
        <div className="mt-6 rounded-2xl border border-danger-border bg-danger-soft/65 p-5 space-y-3">
          <div className="flex items-start gap-3">
            <Clock className="mt-0.5 h-5 w-5 shrink-0 text-danger" />
            <div className="space-y-1">
              <p className="font-semibold text-sm text-ink">
                Daily guest generation limit reached ({quota.used}/{quota.limit})
              </p>
              <p className="text-xs leading-relaxed text-ink-secondary">
                Your guest quota resets at{" "}
                <span className="font-mono font-medium text-ink">
                  {new Date(quota.resetAt).toLocaleTimeString([], {
                    hour: "2-digit",
                    minute: "2-digit",
                  })}
                </span>{" "}
                local time. Meanwhile, you can explore the full interactive
                sample lessons with zero API cost.
              </p>
            </div>
          </div>
          <div className="flex flex-wrap gap-2 pl-8">
            {SAMPLE_LESSON_BUNDLES.map((b) => (
              <Link key={b.lesson.id} href={`/lessons/${b.lesson.id}`}>
                <Button variant="outline" size="sm">
                  <span>{b.lesson.title}</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </Button>
              </Link>
            ))}
          </div>
        </div>
      )}

      {/* Server AI Key Notice (for local/unconfigured environments) */}
      {aiUnconfigured && !quotaDepleted && (
        <div className="mt-6 rounded-2xl border border-highlight/35 bg-highlight-soft/65 p-4 text-xs leading-relaxed text-ink">
          <p className="font-semibold">
            Demo mode — Gemini API key not set on server yet
          </p>
          <p className="mt-1 text-ink-secondary">
            To run live AI generation, set{" "}
            <code className="rounded bg-surface px-1.5 py-0.5 font-mono text-[11px]">
              GOOGLE_GENERATIVE_AI_API_KEY
            </code>{" "}
            in <code className="font-mono">.env.local</code>. You can still try
            every workspace feature right now in the{" "}
            <Link
              href={`/lessons/${SAMPLE_LESSON_BUNDLES[0].lesson.id}`}
              className="font-semibold text-accent-ink underline"
            >
              English sample
            </Link>{" "}
            or{" "}
            <Link
              href={`/lessons/${SAMPLE_LESSON_BUNDLES[1].lesson.id}`}
              className="font-semibold text-accent-ink underline"
            >
              Filipino sample
            </Link>
            .
          </p>
        </div>
      )}

      {/* Active Generation Stepper OR Form */}
      <div className="mt-7">
        {isRunning ? (
          <GenerationStepper stage={stage} chunkCount={parsedChunkCount} />
        ) : (
          <form
            onSubmit={handleGenerate}
            className="space-y-6 rounded-2xl border border-border bg-surface p-5 sm:p-7 paper-shadow"
          >
            {/* Title + Language row */}
            <div className="grid gap-4 sm:grid-cols-[1fr_auto]">
              <div className="space-y-1.5">
                <label
                  htmlFor="lesson-title"
                  className="block text-xs font-semibold text-ink-secondary"
                >
                  Lesson Title (optional)
                </label>
                <input
                  id="lesson-title"
                  type="text"
                  maxLength={110}
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Auto-detected from your notes if left blank"
                  className="w-full rounded-xl border border-border bg-bg/60 px-3.5 py-2.5 text-sm text-ink placeholder:text-ink-muted focus:border-accent focus:bg-surface focus:outline-none"
                />
              </div>

              <div className="space-y-1.5">
                <span className="flex items-center gap-1.5 text-xs font-semibold text-ink-secondary">
                  <Languages className="h-3.5 w-3.5 text-accent" />
                  Output Language
                </span>
                <div
                  role="radiogroup"
                  aria-label="Output language"
                  className="inline-flex h-[42px] items-center rounded-xl border border-border bg-bg/60 p-1"
                >
                  {(
                    [
                      { code: "en", label: "English (EN)" },
                      { code: "fil", label: "Filipino (FIL)" },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.code}
                      type="button"
                      role="radio"
                      aria-checked={language === opt.code}
                      onClick={() => setLanguage(opt.code)}
                      className={`h-full rounded-lg px-3.5 text-xs font-semibold transition-colors cursor-pointer ${
                        language === opt.code
                          ? "bg-accent text-white shadow-xs"
                          : "text-ink-secondary hover:text-ink"
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Source Input Tabs */}
            <div className="space-y-4">
              <AnimatedTabs<InputMode>
                activeTab={mode}
                onChange={setMode}
                layoutId="aralin-ingest-mode-tab"
                tabs={[
                  {
                    id: "paste",
                    label: "Paste Notes",
                    icon: <Type className="h-4 w-4" />,
                  },
                  {
                    id: "upload",
                    label: "Upload PDF / TXT / MD",
                    icon: <FileUp className="h-4 w-4" />,
                  },
                ]}
              />

              {mode === "paste" ? (
                <PasteEditor
                  value={pastedText}
                  onChange={setPastedText}
                  disabled={isRunning}
                />
              ) : (
                <Dropzone
                  file={file}
                  onFileChange={setFile}
                  disabled={isRunning}
                />
              )}
            </div>

            {errorMessage && (
              <div className="flex items-start gap-2.5 rounded-xl border border-danger-border bg-danger-soft/75 p-3.5 text-xs leading-relaxed text-danger">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{errorMessage}</span>
              </div>
            )}

            <div className="flex flex-col gap-3 border-t border-border pt-5 sm:flex-row sm:items-center sm:justify-between">
              <p className="text-xs text-ink-muted">
                Counts as <strong>1 lesson</strong> toward your daily guest quota
                (summary + flashcards + quiz included).
              </p>

              <Button type="submit" size="lg" disabled={!canSubmit}>
                <Sparkles className="h-4 w-4" />
                <span>Generate Study Lesson</span>
              </Button>
            </div>
          </form>
        )}
      </div>
    </PageTransition>
  );
}
