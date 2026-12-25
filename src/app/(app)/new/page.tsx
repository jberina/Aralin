"use client";

import React, { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  Clock,
  FileText,
  FileUp,
  KeyRound,
  Languages,
  Layers,
  SlidersHorizontal,
  Type,
  Zap,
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
  type ParallelCompletion,
  type PipelineStage,
} from "@/components/ingest/generation-stepper";
import { PageTransition } from "@/components/motion/page-transition";
import { AnimatedTabs } from "@/components/motion/animated-tabs";
import { SegmentedControl } from "@/components/motion/segmented-control";
import { BlurFade } from "@/components/ui/blur-fade";
import { DotPattern } from "@/components/ui/dot-pattern";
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
  const [completed, setCompleted] = useState<ParallelCompletion>({
    summary: false,
    flashcards: false,
    quiz: false,
  });
  const [parsedChunkCount, setParsedChunkCount] = useState<number | undefined>();
  const [statusNote, setStatusNote] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [quota, setQuota] = useState<QuotaResponse | null>(null);
  const stepperAnchorRef = useRef<HTMLDivElement | null>(null);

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
  const isFreeMode = activeProvider === "free";
  const quotaDepleted =
    isFreeMode && quota !== null && quota.remaining === 0;
  const wordCount = mode === "paste" ? countWords(pastedText) : 0;

  const canSubmit =
    connected &&
    !isRunning &&
    !quotaDepleted &&
    (mode === "upload" ? file !== null : wordCount >= MIN_WORD_COUNT);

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
    setCompleted({ summary: false, flashcards: false, quiz: false });
    setStage("parsing");
    window.requestAnimationFrame(() => {
      stepperAnchorRef.current?.scrollIntoView({
        behavior: "smooth",
        block: "start",
      });
    });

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
      setStage("generating");

      const lessonId = `lesson-${crypto.randomUUID().slice(0, 12)}`;

      let summary: LessonSummary;
      let rawCards: Array<{ front: string; back: string; sourceIds: string[] }>;
      let quizQuestions: QuizQuestion[];

      if (isLocalMode) {
        // Run Summary, Flashcards, and Quiz concurrently
        const [s, c, q] = await Promise.all([
          generateLocalSummary(chunks, language, resolvedTitle, localConfig).then(
            (res) => {
              setCompleted((prev) => ({ ...prev, summary: true }));
              return res;
            }
          ),
          generateLocalFlashcards(
            chunks,
            language,
            resolvedTitle,
            localConfig
          ).then((res) => {
            setCompleted((prev) => ({ ...prev, flashcards: true }));
            return res;
          }),
          generateLocalQuiz(
            chunks,
            language,
            lessonId,
            resolvedTitle,
            localConfig
          ).then((res) => {
            setCompleted((prev) => ({ ...prev, quiz: true }));
            return res;
          }),
        ]);
        summary = s;
        rawCards = c;
        quizQuestions = q;
      } else {
        const jsonHeaders = getAiRequestHeaders({
          "Content-Type": "application/json",
        });

        // Parallel 3-way cloud generation (~2.5x faster than sequential!)
        const summaryPromise = fetch("/api/generate/summary", {
          method: "POST",
          headers: jsonHeaders,
          body: JSON.stringify({
            generationToken,
            language,
            title: resolvedTitle,
            chunks,
          }),
        }).then(async (res) => {
          const data = await res.json();
          if (!res.ok) {
            throw new Error(data.error || "Could not build the summary.");
          }
          setCompleted((prev) => ({ ...prev, summary: true }));
          return data.summary as LessonSummary;
        });

        const cardsPromise = fetch("/api/generate/flashcards", {
          method: "POST",
          headers: jsonHeaders,
          body: JSON.stringify({
            generationToken,
            language,
            title: resolvedTitle,
            chunks,
          }),
        }).then(async (res) => {
          const data = await res.json();
          if (!res.ok) {
            throw new Error(data.error || "Could not build the flashcards.");
          }
          setCompleted((prev) => ({ ...prev, flashcards: true }));
          return data.cards as Array<{
            front: string;
            back: string;
            sourceIds: string[];
          }>;
        });

        const quizPromise = fetch("/api/generate/quiz", {
          method: "POST",
          headers: jsonHeaders,
          body: JSON.stringify({
            generationToken,
            lessonId,
            language,
            title: resolvedTitle,
            chunks,
          }),
        }).then(async (res) => {
          const data = await res.json();
          if (!res.ok) {
            throw new Error(data.error || "Could not build the quiz.");
          }
          setCompleted((prev) => ({ ...prev, quiz: true }));
          return data.questions as QuizQuestion[];
        });

        [summary, rawCards, quizQuestions] = await Promise.all([
          summaryPromise,
          cardsPromise,
          quizPromise,
        ]);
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

  const previewTitle =
    title.trim() ||
    (file ? file.name.replace(/\.[^.]+$/, "") : "") ||
    (language === "fil" ? "Bagong Aralin" : "Untitled Study Edition");

  const previewFormat =
    mode === "upload"
      ? file
        ? file.name.split(".").pop()?.toUpperCase() || "FILE"
        : "UPLOAD"
      : "NOTES";

  return (
    <PageTransition className="mx-auto max-w-6xl space-y-6 px-4 py-6 sm:px-6 sm:py-9">
      {/* Study Room Studio Header */}
      <BlurFade>
        <section className="relative overflow-hidden rounded-3xl border border-border bg-white/80 p-6 sm:p-8 paper-shadow">
          <DotPattern
            width={22}
            height={22}
            cr={1.05}
            className="opacity-45 [mask-image:radial-gradient(500px_circle_at_88%_18%,white,transparent)]"
          />

          <div className="relative z-10 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
            <div className="space-y-2">
              <div className="inline-flex items-center gap-2 font-mono text-[11px] font-semibold uppercase tracking-[0.16em] text-ink-muted">
                <span className="h-1.5 w-1.5 rounded-full bg-accent" />
                <span>Study Room · Lesson Studio</span>
              </div>
              <h1 className="font-editorial text-3xl sm:text-[42px] font-semibold leading-[1.02] tracking-[-0.035em] text-ink">
                Bind a New Lesson
              </h1>
              <p className="max-w-[54ch] text-sm text-ink-secondary leading-relaxed">
                Upload a PDF, TXT, or Markdown handout, or paste your class
                notes. Aralin builds your cited summary, flashcards, and quiz
                in parallel.
              </p>
            </div>

            {connected && (
              <div className="flex w-full sm:w-auto items-center justify-between sm:justify-start gap-2.5 rounded-full border border-border bg-bg/90 py-1.5 pl-3.5 pr-1.5 shadow-sm">
                <div className="flex min-w-0 items-center gap-2.5">
                  <span className="h-2 w-2 shrink-0 rounded-full bg-success" />
                  <div className="min-w-0 pr-1">
                    <span className="block text-[10px] font-semibold uppercase tracking-[0.08em] text-ink-muted">
                      {isFreeMode && quota
                        ? `Free AI · ${quota.remaining} left today`
                        : activeProviderLabel}
                    </span>
                    <span className="block max-w-[165px] sm:max-w-[190px] truncate font-mono text-xs font-semibold text-ink">
                      {activeModelLabel}
                    </span>
                  </div>
                </div>
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={openConnectDialog}
                  className="h-8 shrink-0 rounded-full bg-white px-3 text-xs"
                >
                  <SlidersHorizontal className="h-3 w-3" />
                  <span>{isFreeMode ? "Use own key" : "Switch"}</span>
                </Button>
              </div>
            )}
          </div>
        </section>
      </BlurFade>

      {/* Only shown if Built-in Free AI has no server key AND user hasn't connected a key yet */}
      {authReady && !connected ? (
        <BlurFade delay={0.08}>
          <MagicCard className="relative overflow-hidden bg-white/90 p-6 sm:p-10">
            <DotPattern
              width={22}
              height={22}
              cr={1}
              className="opacity-35 [mask-image:radial-gradient(460px_circle_at_80%_20%,white,transparent)]"
            />

            <div className="relative z-10 max-w-2xl space-y-5">
              <div className="flex h-11 w-11 items-center justify-center rounded-full border border-accent-border bg-accent-soft text-accent">
                <KeyRound className="h-5 w-5" />
              </div>

              <div className="space-y-2">
                <h2 className="font-editorial text-2xl sm:text-3xl font-semibold tracking-[-0.03em] text-ink">
                  Connect an AI provider to start
                </h2>
                <p className="text-sm leading-relaxed text-ink-secondary">
                  Connect your free Gemini or Groq key, Claude account, or
                  OpenRouter key for fast cloud lessons — or use Instant
                  Offline mode right away.
                </p>
              </div>

              <div className="flex flex-wrap gap-2">
                {[
                  "Gemini 2.5 Flash",
                  "Groq Llama 3.3 70B",
                  "Claude Sonnet 4",
                  "OpenRouter :free",
                  "Ollama / Offline",
                ].map((label) => (
                  <span
                    key={label}
                    className="rounded-full border border-border bg-bg/75 px-3 py-1 font-mono text-[11px] font-medium text-ink-secondary"
                  >
                    {label}
                  </span>
                ))}
              </div>

              <div className="flex flex-col gap-2.5 pt-1 sm:flex-row sm:items-center">
                <ShimmerButton
                  size="lg"
                  onClick={openConnectDialog}
                  className="w-full sm:w-auto rounded-full px-6"
                >
                  <KeyRound className="h-4 w-4" />
                  <span>Connect AI key</span>
                </ShimmerButton>
                <Button
                  variant="outline"
                  size="lg"
                  onClick={() => activateLocalAi({ engine: "extractive" })}
                  className="w-full sm:w-auto rounded-full bg-white"
                >
                  <Zap className="h-4 w-4 text-accent" />
                  <span>Use Instant Offline</span>
                </Button>
              </div>

              <p className="text-xs text-ink-muted">
                Your API keys stay inside your browser and are never stored in a
                server database.
              </p>
            </div>
          </MagicCard>
        </BlurFade>
      ) : (
        <div
          ref={stepperAnchorRef}
          className="grid grid-cols-1 gap-6 scroll-mt-20 lg:grid-cols-[minmax(0,1fr)_320px] lg:items-start"
        >
          {/* Left Studio Form / Stepper */}
          <BlurFade delay={0.06} className="min-w-0 space-y-5">
            {quotaDepleted && quota && (
              <div className="rounded-2xl border border-danger-border bg-danger-soft/75 p-5 space-y-3">
                <div className="flex items-start gap-3">
                  <Clock className="mt-0.5 h-5 w-5 shrink-0 text-danger" />
                  <div className="space-y-1">
                    <p className="font-semibold text-sm text-ink">
                      Daily free lesson limit reached ({quota.used}/{quota.limit})
                    </p>
                    <p className="text-xs leading-relaxed text-ink-secondary">
                      Free lessons reset at{" "}
                      <span className="font-mono font-medium text-ink">
                        {new Date(quota.resetAt).toLocaleTimeString([], {
                          hour: "2-digit",
                          minute: "2-digit",
                        })}
                      </span>{" "}
                      local time. Connect your own free Gemini or Groq key for
                      unlimited lessons right now.
                    </p>
                  </div>
                </div>
                <div className="flex flex-wrap gap-2 pl-8">
                  <Button
                    size="sm"
                    className="rounded-full"
                    onClick={openConnectDialog}
                  >
                    <KeyRound className="h-3.5 w-3.5" />
                    <span>Use own key (unlimited)</span>
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    className="rounded-full bg-white"
                    onClick={() => activateLocalAi({ engine: "extractive" })}
                  >
                    <Zap className="h-3.5 w-3.5" />
                    <span>Instant Offline</span>
                  </Button>
                </div>
              </div>
            )}

            {isRunning ? (
              <GenerationStepper
                stage={stage}
                completed={completed}
                chunkCount={parsedChunkCount}
                statusNote={statusNote}
              />
            ) : (
              <MagicCard className="relative bg-white/90 p-5 sm:p-7">
                <form onSubmit={handleGenerate} className="space-y-6">
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-[minmax(0,1fr)_auto]">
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
                        className="w-full rounded-xl border border-border bg-bg/55 px-3.5 py-2.5 text-base sm:text-sm text-ink placeholder:text-ink-muted focus:border-[#141414]/45 focus:bg-white focus:outline-none"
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
                        className="h-[44px] w-full sm:w-auto justify-between sm:justify-start rounded-full"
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
                      <span className="break-words">{errorMessage}</span>
                    </div>
                  )}

                  <div className="flex flex-col gap-3 border-t border-border pt-5 sm:flex-row sm:items-center sm:justify-between">
                    <p className="text-xs text-ink-muted">
                      {isFreeMode
                        ? "Uses 1 of your daily free lessons. Summary, flashcards, and quiz build in parallel."
                        : isLocalMode
                          ? "Runs directly on your device with no daily limit."
                          : "Runs via your own API key with no Aralin daily limit."}
                    </p>

                    <ShimmerButton
                      type="submit"
                      size="lg"
                      disabled={!canSubmit}
                      className="w-full sm:w-auto rounded-full px-6"
                    >
                      <span>Create study lesson</span>
                      <ArrowRight className="h-4 w-4 transition-transform duration-200 group-hover:-rotate-45" />
                    </ShimmerButton>
                  </div>
                </form>
              </MagicCard>
            )}
          </BlurFade>

          {/* Right Rail: Live Hardcover Edition Preview (hidden on mobile while generating) */}
          <BlurFade
            delay={0.12}
            className={`min-w-0 lg:sticky lg:top-24 space-y-4 ${
              isRunning ? "hidden lg:block" : "block"
            }`}
          >
            <MagicCard className="bg-white/85 p-5">
              <div className="flex items-center justify-between">
                <span className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-ink-muted">
                  Live edition preview
                </span>
                {isFreeMode && (
                  <Badge variant="success" className="text-[10px]">
                    Free AI
                  </Badge>
                )}
                {isLocalMode && (
                  <Badge variant="outline" className="text-[10px]">
                    Offline
                  </Badge>
                )}
              </div>

              <div
                className="relative mt-4 overflow-hidden rounded-[3px_12px_12px_3px] border border-black/12 p-5 shadow-[0_18px_36px_-16px_rgba(20,20,20,0.28)] transition-colors duration-300"
                style={{
                  backgroundColor: language === "fil" ? "#f26b1d" : "#ecebe6",
                  color: "#141414",
                }}
              >
                <span
                  aria-hidden="true"
                  className="absolute inset-y-0 left-0 w-2.5"
                  style={{
                    backgroundColor: language === "fil" ? "#c9520f" : "#cfccc4",
                  }}
                />
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-y-0 left-2.5 w-[3px] bg-gradient-to-r from-black/20 via-white/30 to-transparent"
                />

                <div className="pl-3 space-y-5">
                  <div className="flex items-center justify-between border-b border-black/15 pb-2 font-mono text-[10px] font-semibold uppercase tracking-[0.12em]">
                    <span>
                      {language === "fil" ? "ARALIN · FIL" : "ARALIN · EN"}
                    </span>
                    <span>{previewFormat}</span>
                  </div>

                  <div className="min-h-[78px]">
                    <p className="font-editorial text-[22px] font-bold leading-[1.06] tracking-[-0.03em] line-clamp-3 break-words [overflow-wrap:anywhere]">
                      {previewTitle}
                    </p>
                  </div>

                  <div className="flex items-center justify-between border-t border-black/15 pt-2.5 font-mono text-[10px] opacity-75">
                    <span>
                      {mode === "upload"
                        ? file
                          ? `${Math.max(1, Math.round(file.size / 1024))} KB`
                          : "Ready for file"
                        : `${wordCount} words`}
                    </span>
                    <span>{new Date().getFullYear()}</span>
                  </div>
                </div>
              </div>

              <div className="mt-5 space-y-2.5">
                <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-ink-muted">
                  Bound into your lesson
                </p>
                {[
                  {
                    icon: FileText,
                    title: "Cited Summary & A4 PDF",
                    sub: "Every takeaway tied to a source passage.",
                  },
                  {
                    icon: Layers,
                    title: "Timed Flashcards",
                    sub: "Spaced repetition saved locally offline.",
                  },
                  {
                    icon: BookOpen,
                    title: "Practice Quiz & Rubric",
                    sub: "MCQs and key-point short answers.",
                  },
                ].map((item) => {
                  const Icon = item.icon;
                  return (
                    <div
                      key={item.title}
                      className="flex items-start gap-2.5 rounded-xl border border-border/80 bg-bg/60 p-2.5"
                    >
                      <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-white text-accent border border-border">
                        <Icon className="h-3.5 w-3.5" />
                      </span>
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-ink">
                          {item.title}
                        </p>
                        <p className="text-[11px] text-ink-secondary">
                          {item.sub}
                        </p>
                      </div>
                    </div>
                  );
                })}
              </div>

              {canSubmit && (
                <div className="mt-4 flex items-center gap-1.5 rounded-full bg-success-soft px-3 py-1.5 text-[11px] font-medium text-success">
                  <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                  <span>Ready to bind your study lesson</span>
                </div>
              )}
            </MagicCard>
          </BlurFade>
        </div>
      )}
    </PageTransition>
  );
}
