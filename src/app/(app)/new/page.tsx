"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  ArrowRight,
  Clock,
  FileUp,
  KeyRound,
  Languages,
  SlidersHorizontal,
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
import { getAiRequestHeaders } from "@/lib/ai/client-key";
import { SAMPLE_LESSON_BUNDLES } from "@/data/sample-lessons";
import { useGeminiAccount } from "@/components/auth/gemini-account-provider";
import { Dropzone } from "@/components/ingest/dropzone";
import { PasteEditor } from "@/components/ingest/paste-editor";
import {
  GenerationStepper,
  type PipelineStage,
} from "@/components/ingest/generation-stepper";
import { PageTransition } from "@/components/motion/page-transition";
import { AnimatedTabs } from "@/components/motion/animated-tabs";
import { SegmentedControl } from "@/components/motion/segmented-control";
import { MagicCard } from "@/components/ui/magic-card";
import { ShimmerButton } from "@/components/ui/shimmer-button";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { useToast } from "@/components/ui/toast";
import type { QuotaResponse } from "@/components/layout/quota-badge";

type InputMode = "paste" | "upload";

export default function NewLessonPage() {
  const router = useRouter();
  const { toast } = useToast();
  const {
    ready: authReady,
    connected,
    selectedModel,
    models,
    openConnectDialog,
  } = useGeminiAccount();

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
    void fetch("/api/quota", {
      cache: "no-store",
      headers: getAiRequestHeaders(),
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: QuotaResponse | null) => {
        if (data) setQuota(data);
      })
      .catch(() => {});
  }, [connected, selectedModel]);

  const isRunning = stage !== "idle";
  const quotaDepleted = quota !== null && quota.remaining === 0;

  const canSubmit =
    connected &&
    !isRunning &&
    !quotaDepleted &&
    (mode === "upload"
      ? file !== null
      : countWords(pastedText) >= MIN_WORD_COUNT);

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!connected) {
      openConnectDialog();
      return;
    }
    if (!canSubmit) return;

    setErrorMessage(null);
    setParsedChunkCount(undefined);
    setStage("parsing");

    try {
      let ingestRes: Response;
      if (mode === "upload" && file) {
        const fd = new FormData();
        fd.append("file", file);
        if (title.trim()) fd.append("title", title.trim());
        ingestRes = await fetch("/api/ingest", {
          method: "POST",
          headers: getAiRequestHeaders(),
          body: fd,
        });
      } else {
        ingestRes = await fetch("/api/ingest", {
          method: "POST",
          headers: getAiRequestHeaders({ "Content-Type": "application/json" }),
          body: JSON.stringify({
            text: pastedText,
            title: title.trim() || undefined,
          }),
        });
      }

      const ingestData = await ingestRes.json();
      if (!ingestRes.ok) {
        if (ingestRes.status === 401) {
          openConnectDialog();
        }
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
      const jsonHeaders = getAiRequestHeaders({
        "Content-Type": "application/json",
      });

      setStage("summary");
      const summaryRes = await fetch("/api/generate/summary", {
        method: "POST",
        headers: jsonHeaders,
        body: JSON.stringify({
          generationToken,
          language,
          title: resolvedTitle,
          chunks,
        }),
      });
      const summaryData = await summaryRes.json();
      if (!summaryRes.ok) {
        throw new Error(summaryData.error || "Could not build the summary.");
      }
      const summary = summaryData.summary as LessonSummary;

      setStage("flashcards");
      const cardsRes = await fetch("/api/generate/flashcards", {
        method: "POST",
        headers: jsonHeaders,
        body: JSON.stringify({
          generationToken,
          language,
          title: resolvedTitle,
          chunks,
        }),
      });
      const cardsData = await cardsRes.json();
      if (!cardsRes.ok) {
        throw new Error(cardsData.error || "Could not build the flashcards.");
      }
      const rawCards = cardsData.cards as Array<{
        front: string;
        back: string;
        sourceIds: string[];
      }>;

      setStage("quiz");
      const quizRes = await fetch("/api/generate/quiz", {
        method: "POST",
        headers: jsonHeaders,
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
        throw new Error(quizData.error || "Could not build the quiz.");
      }
      const quizQuestions = quizData.questions as QuizQuestion[];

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
        title: "Lesson ready",
        description: `Created ${flashcards.length} flashcards and ${quizQuestions.length} quiz items with ${selectedModel}.`,
        tone: "success",
      });

      router.push(`/lessons/${lessonId}`);
    } catch (err) {
      setStage("idle");
      const message =
        err instanceof Error
          ? err.message
          : "Something went wrong while creating your lesson.";
      setErrorMessage(message);
    }
  };

  return (
    <PageTransition className="mx-auto max-w-3xl px-4 py-6 sm:px-6 sm:py-10">
      <div className="space-y-2">
        <h1 className="font-display text-3xl sm:text-4xl font-semibold tracking-[-0.02em] text-ink">
          New study lesson
        </h1>
        <p className="text-sm text-ink-secondary leading-relaxed">
          Upload a PDF, TXT, or Markdown handout, or paste your class notes
          below. Aralin builds a cited summary, flashcards, and a practice quiz
          using your chosen Gemini model.
        </p>
      </div>

      {/* Required Gemini Account Login Gate */}
      {authReady && !connected ? (
        <div className="mt-7 space-y-5">
          <MagicCard className="p-6 sm:p-8">
            <div className="space-y-5">
              <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-accent-border bg-accent-soft text-accent">
                <KeyRound className="h-5 w-5" />
              </div>

              <div className="space-y-2">
                <h2 className="font-display text-2xl sm:text-3xl font-semibold text-ink">
                  Sign in to your Gemini account to continue
                </h2>
                <p className="max-w-[54ch] text-sm leading-relaxed text-ink-secondary">
                  Aralin connects directly to your Gemini account and loads
                  every model you have access to, including Gemini 2.5 Flash,
                  Gemini 2.5 Pro, preview releases, and custom model IDs.
                </p>
              </div>

              <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
                <ShimmerButton
                  size="lg"
                  onClick={openConnectDialog}
                  className="w-full sm:w-auto"
                >
                  <KeyRound className="h-4 w-4" />
                  <span>Sign in to Gemini</span>
                </ShimmerButton>
                <Link href="/dashboard" className="w-full sm:w-auto">
                  <Button
                    variant="outline"
                    size="lg"
                    className="w-full sm:w-auto rounded-xl"
                  >
                    <span>Explore sample lessons</span>
                    <ArrowRight className="h-4 w-4" />
                  </Button>
                </Link>
              </div>

              <p className="text-xs text-ink-muted">
                Your credentials stay inside your browser and are never saved on
                a server database.
              </p>
            </div>
          </MagicCard>
        </div>
      ) : (
        <>
          {/* Active Gemini Model Bar */}
          {connected && (
            <div className="mt-6 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border bg-surface px-4 py-3 paper-shadow">
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="h-2.5 w-2.5 shrink-0 rounded-full bg-success" />
                <div className="min-w-0">
                  <p className="text-xs text-ink-secondary">Active Gemini model</p>
                  <p className="font-mono text-xs sm:text-sm font-semibold text-ink truncate">
                    {selectedModel}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <Badge variant="default" className="hidden sm:inline-flex font-mono text-[11px]">
                  {models.length} models
                </Badge>
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={openConnectDialog}
                >
                  <SlidersHorizontal className="h-3.5 w-3.5" />
                  <span>Change model</span>
                </Button>
              </div>
            </div>
          )}

          {/* Daily Quota Banner */}
          {quotaDepleted && quota && (
            <div className="mt-5 rounded-2xl border border-danger-border bg-danger-soft/65 p-5 space-y-3">
              <div className="flex items-start gap-3">
                <Clock className="mt-0.5 h-5 w-5 shrink-0 text-danger" />
                <div className="space-y-1">
                  <p className="font-semibold text-sm text-ink">
                    Daily lesson limit reached ({quota.used}/{quota.limit})
                  </p>
                  <p className="text-xs leading-relaxed text-ink-secondary">
                    Your limit resets at{" "}
                    <span className="font-mono font-medium text-ink">
                      {new Date(quota.resetAt).toLocaleTimeString([], {
                        hour: "2-digit",
                        minute: "2-digit",
                      })}
                    </span>{" "}
                    local time. Both built-in sample lessons stay open anytime.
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

          {/* Active Stepper or Form */}
          <div className="mt-6">
            {isRunning ? (
              <GenerationStepper stage={stage} chunkCount={parsedChunkCount} />
            ) : (
              <form
                onSubmit={handleGenerate}
                className="space-y-6 rounded-2xl border border-border bg-surface p-4 sm:p-7 paper-shadow"
              >
                {/* Title + Language row */}
                <div className="grid gap-4 sm:grid-cols-[1fr_auto]">
                  <div className="space-y-1.5">
                    <label
                      htmlFor="lesson-title"
                      className="block text-xs font-semibold text-ink-secondary"
                    >
                      Lesson title (optional)
                    </label>
                    <input
                      id="lesson-title"
                      type="text"
                      maxLength={110}
                      value={title}
                      onChange={(e) => setTitle(e.target.value)}
                      placeholder="Detected from your notes if left blank"
                      className="w-full rounded-xl border border-border bg-bg/60 px-3.5 py-2.5 text-base sm:text-sm text-ink placeholder:text-ink-muted focus:border-accent focus:bg-surface focus:outline-none"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <span className="flex items-center gap-1.5 text-xs font-semibold text-ink-secondary">
                      <Languages className="h-3.5 w-3.5 text-accent" />
                      Output language
                    </span>
                    <SegmentedControl
                      ariaLabel="Output language"
                      layoutId="new-lesson-language"
                      size="md"
                      value={language}
                      onChange={setLanguage}
                      className="h-[44px] w-full sm:w-auto justify-between sm:justify-start"
                      options={[
                        { value: "en", label: "English (EN)" },
                        { value: "fil", label: "Filipino (FIL)" },
                      ]}
                    />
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
                        label: "Paste notes",
                        icon: <Type className="h-4 w-4" />,
                      },
                      {
                        id: "upload",
                        label: "Upload file",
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
                    Counts as <strong>1 lesson</strong> toward your daily limit
                    (summary, flashcards, and quiz included).
                  </p>

                  <ShimmerButton
                    type="submit"
                    size="lg"
                    disabled={!canSubmit}
                    className="w-full sm:w-auto"
                  >
                    <span>Create study lesson</span>
                    <ArrowRight className="h-4 w-4 transition-transform duration-150 group-hover:translate-x-0.5" />
                  </ShimmerButton>
                </div>
              </form>
            )}
          </div>
        </>
      )}
    </PageTransition>
  );
}
