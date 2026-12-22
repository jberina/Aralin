"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  ArrowRight,
  Clock,
  Cpu,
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
import {
  generateLocalFlashcards,
  generateLocalQuiz,
  generateLocalSummary,
} from "@/lib/ai/local-ai";
import { useAiAccount } from "@/components/auth/gemini-account-provider";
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
    activeProvider,
    connected,
    activeProviderLabel,
    activeModelLabel,
    localConfig,
    openConnectDialog,
    activateLocalAi,
  } = useAiAccount();

  const [mode, setMode] = useState<InputMode>("paste");
  const [title, setTitle] = useState("");
  const [language, setLanguage] = useState<LanguageCode>("en");
  const [pastedText, setPastedText] = useState("");
  const [file, setFile] = useState<File | null>(null);

  const [stage, setStage] = useState<PipelineStage>("idle");
  const [parsedChunkCount, setParsedChunkCount] = useState<number | undefined>();
  const [statusNote, setStatusNote] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [quota, setQuota] = useState<QuotaResponse | null>(null);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const presetTopic = params.get("topic")?.trim();
    const presetLang = params.get("lang")?.trim();
    if (presetTopic) {
      setTitle(presetTopic.slice(0, 110));
    }
    if (presetLang === "en" || presetLang === "fil") {
      setLanguage(presetLang);
    } else {
      void getDefaultLanguage().then((lang) => setLanguage(lang));
    }
    void fetch("/api/quota", {
      cache: "no-store",
      headers: getAiRequestHeaders(),
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: QuotaResponse | null) => {
        if (data) setQuota(data);
      })
      .catch(() => {});
  }, [connected, activeProvider, activeModelLabel]);

  const isRunning = stage !== "idle";
  const isLocalMode = activeProvider === "local";
  const quotaDepleted =
    !isLocalMode && quota !== null && quota.remaining === 0;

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
    setStatusNote(null);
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
        generationToken?: string;
        quota?: QuotaResponse;
      };

      if (updatedQuota) {
        setQuota((prev) => ({ ...(prev ?? {}), ...updatedQuota }));
        window.dispatchEvent(new Event("aralin:quota-updated"));
      }
      setParsedChunkCount(chunks.length);

      const lessonId = `lesson-${crypto.randomUUID().slice(0, 12)}`;

      let summary: LessonSummary;
      let rawCards: Array<{ front: string; back: string; sourceIds: string[] }>;
      let quizQuestions: QuizQuestion[];

      if (isLocalMode) {
        const onProgress = (p: { progress: number; text: string }) => {
          const pct = Math.round(p.progress * 100);
          setStatusNote(
            pct > 0 && pct < 100
              ? `Loading local AI (${pct}%): ${p.text}`
              : p.text
          );
        };

        setStage("summary");
        summary = await generateLocalSummary(
          chunks,
          language,
          resolvedTitle,
          localConfig,
          onProgress
        );
        setStatusNote(null);

        setStage("flashcards");
        rawCards = await generateLocalFlashcards(
          chunks,
          language,
          resolvedTitle,
          localConfig,
          onProgress
        );

        setStage("quiz");
        quizQuestions = await generateLocalQuiz(
          chunks,
          language,
          lessonId,
          resolvedTitle,
          localConfig,
          onProgress
        );
      } else {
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
        summary = summaryData.summary as LessonSummary;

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
        rawCards = cardsData.cards as Array<{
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
        quizQuestions = quizData.questions as QuizQuestion[];
      }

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
        description: `Created ${flashcards.length} flashcards and ${quizQuestions.length} quiz items via ${activeProviderLabel}.`,
        tone: "success",
      });

      router.push(`/lessons/${lessonId}`);
    } catch (err) {
      setStage("idle");
      setStatusNote(null);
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
          using Gemini, Claude, or Local AI.
        </p>
      </div>

      {/* Unified AI Provider Gate */}
      {authReady && !connected ? (
        <div className="mt-7">
          <MagicCard className="p-6 sm:p-8">
            <div className="space-y-5">
              <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-accent-border bg-accent-soft text-accent">
                <KeyRound className="h-5 w-5" />
              </div>

              <div className="space-y-2">
                <h2 className="font-display text-2xl sm:text-3xl font-semibold text-ink">
                  Choose how you want to power Aralin
                </h2>
                <p className="max-w-[54ch] text-sm leading-relaxed text-ink-secondary">
                  Sign in with your Gemini or Claude account to pick any cloud
                  model, or switch to Local AI to run offline with WebGPU,
                  Ollama, or instant extraction.
                </p>
              </div>

              <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
                <ShimmerButton
                  size="lg"
                  onClick={openConnectDialog}
                  className="w-full sm:w-auto"
                >
                  <KeyRound className="h-4 w-4" />
                  <span>Connect Gemini or Claude</span>
                </ShimmerButton>
                <Button
                  variant="outline"
                  size="lg"
                  onClick={() => activateLocalAi()}
                  className="w-full sm:w-auto rounded-xl"
                >
                  <Cpu className="h-4 w-4 text-accent" />
                  <span>Use Local AI (no key)</span>
                </Button>
              </div>

              <p className="text-xs text-ink-muted">
                Your API keys stay inside your browser and are never saved to a
                server database.
              </p>
            </div>
          </MagicCard>
        </div>
      ) : (
        <>
          {/* Active AI Provider & Model Bar */}
          {connected && (
            <div className="mt-6 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border bg-surface px-4 py-3 paper-shadow">
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="h-2.5 w-2.5 shrink-0 rounded-full bg-success" />
                <div className="min-w-0">
                  <p className="text-xs text-ink-secondary">
                    Active AI ({activeProviderLabel})
                  </p>
                  <p className="font-mono text-xs sm:text-sm font-semibold text-ink truncate">
                    {activeModelLabel}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                {isLocalMode && (
                  <Badge variant="success" className="hidden sm:inline-flex">
                    No API key
                  </Badge>
                )}
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={openConnectDialog}
                >
                  <SlidersHorizontal className="h-3.5 w-3.5" />
                  <span>Switch AI</span>
                </Button>
              </div>
            </div>
          )}

          {/* Cloud Daily Quota Banner */}
          {quotaDepleted && quota && (
            <div className="mt-5 rounded-2xl border border-danger-border bg-danger-soft/65 p-5 space-y-3">
              <div className="flex items-start gap-3">
                <Clock className="mt-0.5 h-5 w-5 shrink-0 text-danger" />
                <div className="space-y-1">
                  <p className="font-semibold text-sm text-ink">
                    Daily cloud lesson limit reached ({quota.used}/{quota.limit})
                  </p>
                  <p className="text-xs leading-relaxed text-ink-secondary">
                    Your cloud limit resets at{" "}
                    <span className="font-mono font-medium text-ink">
                      {new Date(quota.resetAt).toLocaleTimeString([], {
                        hour: "2-digit",
                        minute: "2-digit",
                      })}
                    </span>{" "}
                    local time, or switch to Local AI right now with no limit.
                  </p>
                </div>
              </div>
              <div className="pl-8">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => activateLocalAi()}
                >
                  <Cpu className="h-3.5 w-3.5" />
                  <span>Switch to Local AI</span>
                </Button>
              </div>
            </div>
          )}

          {/* Active Stepper or Form */}
          <div className="mt-6">
            {isRunning ? (
              <GenerationStepper
                stage={stage}
                chunkCount={parsedChunkCount}
                statusNote={statusNote}
              />
            ) : (
              <form
                onSubmit={handleGenerate}
                className="space-y-6 rounded-2xl border border-border bg-surface p-4 sm:p-7 paper-shadow"
              >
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
                    {isLocalMode
                      ? "Runs directly on your device with no daily cloud quota."
                      : "Counts as 1 lesson toward your daily cloud limit (summary, flashcards, and quiz included)."}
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
