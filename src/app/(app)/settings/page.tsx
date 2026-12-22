"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  ArrowRight,
  Download,
  FileText,
  HardDrive,
  KeyRound,
  Languages,
  Loader2,
  SlidersHorizontal,
  Trash2,
} from "lucide-react";
import type { LanguageCode } from "@/lib/db/types";
import {
  clearAllLocalData,
  getUserPreferences,
  listAllLessons,
  updateUserPreferences,
} from "@/lib/db/repository";
import { getAralinDb } from "@/lib/db/indexeddb";
import { downloadAllSummariesPdf } from "@/lib/export/summary-pdf";
import { useAiAccount } from "@/components/auth/gemini-account-provider";
import { PageTransition } from "@/components/motion/page-transition";
import { SegmentedControl } from "@/components/motion/segmented-control";
import { BlurFade } from "@/components/ui/blur-fade";
import { BorderBeam } from "@/components/ui/border-beam";
import { DotPattern } from "@/components/ui/dot-pattern";
import { MagicCard } from "@/components/ui/magic-card";
import { NumberTicker } from "@/components/ui/number-ticker";
import { ShimmerButton } from "@/components/ui/shimmer-button";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { useToast } from "@/components/ui/toast";

interface StorageCounts {
  lessons: number;
  flashcards: number;
  quizAttempts: number;
  reviewLogs: number;
}

export default function SettingsPage() {
  const { toast } = useToast();
  const {
    connected,
    activeProviderLabel,
    activeModelLabel,
    openConnectDialog,
  } = useAiAccount();

  const [defaultLanguage, setDefaultLanguage] = useState<LanguageCode>("en");
  const [counts, setCounts] = useState<StorageCounts>({
    lessons: 0,
    flashcards: 0,
    quizAttempts: 0,
    reviewLogs: 0,
  });
  const [clearDialogOpen, setClearDialogOpen] = useState(false);
  const [exportingPdf, setExportingPdf] = useState(false);
  const [busy, setBusy] = useState(false);

  const refreshStats = useCallback(async () => {
    const db = getAralinDb();
    const [lessons, flashcards, quizAttempts, reviewLogs, prefs] =
      await Promise.all([
        db.lessons.count(),
        db.flashcards.count(),
        db.quizAttempts.count(),
        db.reviewLogs.count(),
        getUserPreferences(),
      ]);
    setCounts({ lessons, flashcards, quizAttempts, reviewLogs });
    setDefaultLanguage(prefs.defaultLanguage);
  }, []);

  useEffect(() => {
    void refreshStats();
  }, [refreshStats]);

  const handleLanguageChange = async (lang: LanguageCode) => {
    setDefaultLanguage(lang);
    await updateUserPreferences({ defaultLanguage: lang });
    toast({
      title: "Default language updated",
      description:
        lang === "fil"
          ? "New lessons will default to Filipino (FIL)."
          : "New lessons will default to English (EN).",
      tone: "success",
    });
  };

  const handleExportAllPdf = async () => {
    setExportingPdf(true);
    try {
      const allLessons = await listAllLessons();
      const result = await downloadAllSummariesPdf(allLessons);
      toast({
        title: "Study book PDF downloaded",
        description: `Compiled ${result.topicCount} topic summary${result.topicCount === 1 ? "" : " reports"} across ${result.pageCount} pages.`,
        tone: "success",
      });
    } catch (err) {
      toast({
        title: "PDF export failed",
        description:
          err instanceof Error
            ? err.message
            : "Could not build the all-topics summary PDF.",
        tone: "error",
      });
    } finally {
      setExportingPdf(false);
    }
  };

  const handleClearAll = async () => {
    setBusy(true);
    try {
      await clearAllLocalData();
      await refreshStats();
      setClearDialogOpen(false);
      toast({
        title: "Local data cleared",
        description: "All lessons, flashcards, and quiz attempts were removed.",
      });
    } finally {
      setBusy(false);
    }
  };

  return (
    <PageTransition className="mx-auto max-w-5xl space-y-6 px-4 py-6 sm:px-6 sm:py-9">
      {/* Study Room Editorial Archive Header */}
      <BlurFade>
        <section className="relative overflow-hidden rounded-3xl border border-border bg-white/80 p-6 sm:p-8 paper-shadow">
          <DotPattern
            width={22}
            height={22}
            cr={1.05}
            className="opacity-45 [mask-image:radial-gradient(500px_circle_at_88%_18%,white,transparent)]"
          />

          <div className="relative z-10 space-y-2">
            <div className="inline-flex items-center gap-2 font-mono text-[11px] font-semibold uppercase tracking-[0.16em] text-ink-muted">
              <span className="h-1.5 w-1.5 rounded-full bg-accent" />
              <span>Study Room · Settings &amp; Archive</span>
            </div>
            <h1 className="font-editorial text-3xl sm:text-[42px] font-semibold leading-[1.02] tracking-[-0.035em] text-ink">
              Workspace &amp; Export
            </h1>
            <p className="max-w-[54ch] text-sm text-ink-secondary leading-relaxed">
              Manage your Gemini, Claude, or Local AI providers, choose your
              default study language, and compile all topic summaries into one
              printable A4 PDF book.
            </p>
          </div>
        </section>
      </BlurFade>

      {/* Two-Column Bento: AI Account Hub + Default Study Language (Light-only) */}
      <div className="grid gap-5 md:grid-cols-2">
        <BlurFade delay={0.06}>
          <MagicCard className="h-full bg-white/90 p-6">
            <div className="flex h-full flex-col justify-between gap-5">
              <div className="space-y-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="flex h-8 w-8 items-center justify-center rounded-full border border-accent-border bg-accent-soft text-accent">
                      <KeyRound className="h-4 w-4" />
                    </span>
                    <h2 className="font-editorial text-xl font-semibold tracking-[-0.02em] text-ink">
                      AI account &amp; model
                    </h2>
                  </div>
                  <Badge variant={connected ? "success" : "highlight"}>
                    {connected ? activeProviderLabel : "Not configured"}
                  </Badge>
                </div>

                <div className="rounded-xl border border-border bg-bg/65 px-3.5 py-2.5">
                  <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.12em] text-ink-muted">
                    Active engine
                  </p>
                  <p className="mt-0.5 truncate font-mono text-xs font-semibold text-ink">
                    {connected ? activeModelLabel : "No provider selected yet"}
                  </p>
                </div>

                <p className="text-xs leading-relaxed text-ink-secondary">
                  Switch anytime between Google Gemini, Anthropic Claude,
                  Browser WebGPU, local Ollama, or instant offline extraction.
                </p>
              </div>

              <div>
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={openConnectDialog}
                  className="rounded-full bg-white hover:bg-[#141414] hover:text-[#f4f1ea] hover:border-[#141414]"
                >
                  <SlidersHorizontal className="h-3.5 w-3.5" />
                  <span>
                    {connected
                      ? "Manage AI accounts & models"
                      : "Choose AI provider"}
                  </span>
                </Button>
              </div>
            </div>
          </MagicCard>
        </BlurFade>

        <BlurFade delay={0.1}>
          <MagicCard className="h-full bg-white/90 p-6">
            <div className="flex h-full flex-col justify-between gap-5">
              <div className="space-y-3.5">
                <div className="flex items-center gap-2">
                  <span className="flex h-8 w-8 items-center justify-center rounded-full border border-border bg-bg text-accent">
                    <Languages className="h-4 w-4" />
                  </span>
                  <h2 className="font-editorial text-xl font-semibold tracking-[-0.02em] text-ink">
                    Default study language
                  </h2>
                </div>

                <p className="text-xs leading-relaxed text-ink-secondary">
                  Applied automatically when generating new summaries,
                  flashcards, and rubric-graded quizzes. You can still override
                  it per lesson inside the studio.
                </p>
              </div>

              <div className="pt-1">
                <SegmentedControl
                  ariaLabel="Default output language"
                  layoutId="settings-default-lang"
                  size="md"
                  value={defaultLanguage}
                  onChange={(val) => void handleLanguageChange(val)}
                  className="rounded-full"
                  options={[
                    { value: "en", label: "English (EN)" },
                    { value: "fil", label: "Filipino (FIL)" },
                  ]}
                />
              </div>
            </div>
          </MagicCard>
        </BlurFade>
      </div>

      {/* Full-Width Study Archive & Compiled All-Topics Summary PDF Book */}
      <BlurFade delay={0.14}>
        <MagicCard className="relative overflow-hidden bg-white/90 p-6 sm:p-7">
          {counts.lessons > 0 && <BorderBeam duration={9} />}
          <DotPattern
            width={22}
            height={22}
            cr={1}
            className="opacity-30 [mask-image:radial-gradient(480px_circle_at_92%_12%,white,transparent)]"
          />

          <div className="relative z-10 space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <span className="flex h-8 w-8 items-center justify-center rounded-full border border-success-border bg-success-soft text-success">
                  <HardDrive className="h-4 w-4" />
                </span>
                <div>
                  <h2 className="font-editorial text-xl font-semibold tracking-[-0.02em] text-ink">
                    Study archive &amp; compiled PDF book
                  </h2>
                  <p className="text-xs text-ink-secondary">
                    Stored locally in this browser with IndexedDB.
                  </p>
                </div>
              </div>
              <span className="rounded-full border border-border bg-bg px-3 py-1 font-mono text-[11px] font-medium text-ink-muted">
                IndexedDB · Offline ready
              </span>
            </div>

            {/* 4 Animated Bento Stat Tiles */}
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              {[
                { label: "Lessons", value: counts.lessons },
                { label: "Flashcards", value: counts.flashcards },
                { label: "Card reviews", value: counts.reviewLogs },
                { label: "Quiz attempts", value: counts.quizAttempts },
              ].map((item) => (
                <div
                  key={item.label}
                  className="rounded-2xl border border-border bg-bg/65 px-4 py-3.5"
                >
                  <p className="font-mono text-2xl font-bold text-ink tabular-nums">
                    <NumberTicker value={item.value} />
                  </p>
                  <p className="mt-0.5 text-xs font-medium text-ink-secondary">
                    {item.label}
                  </p>
                </div>
              ))}
            </div>

            {/* Signature Compiled Study Book PDF Strip (inspired by landing hardcovers) */}
            <div className="flex flex-col gap-5 rounded-2xl border border-border bg-bg/60 p-5 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-start gap-4">
                {/* Mini Swiss hardcover book icon echoing landing page */}
                <div
                  aria-hidden="true"
                  className="relative hidden sm:flex h-16 w-12 shrink-0 flex-col justify-between overflow-hidden rounded-[2px_6px_6px_2px] border border-black/15 bg-[#1f4a3a] p-2 text-[#efe6d4] shadow-[inset_4px_0_0_rgba(0,0,0,0.25),0_10px_20px_-8px_rgba(20,20,20,0.3)]"
                >
                  <span className="font-mono text-[7px] font-bold tracking-wider opacity-80">
                    A4
                  </span>
                  <span className="font-editorial text-[9px] font-bold leading-tight">
                    Study Book
                  </span>
                </div>

                <div className="space-y-1">
                  <div className="flex items-center gap-2 text-sm font-semibold text-ink">
                    <FileText className="h-4 w-4 text-accent" />
                    <span>Export all topic summaries as PDF</span>
                  </div>
                  <p className="max-w-[52ch] text-xs leading-relaxed text-ink-secondary">
                    Compiles a single printable A4 study book with a cover
                    sheet, numbered Table of Contents, and every topic&apos;s
                    overview, cited sections, definitions, and exam notes.
                  </p>
                </div>
              </div>

              <ShimmerButton
                size="md"
                disabled={exportingPdf || counts.lessons === 0}
                onClick={() => void handleExportAllPdf()}
                className="w-full sm:w-auto shrink-0 rounded-full px-5"
              >
                {exportingPdf ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Download className="h-4 w-4" />
                )}
                <span>Export study book</span>
                <ArrowRight className="h-3.5 w-3.5 transition-transform duration-200 group-hover:-rotate-45" />
              </ShimmerButton>
            </div>

            {/* Danger Cleanup Row */}
            <div className="flex flex-col gap-2 border-t border-border pt-4 sm:flex-row sm:items-center sm:justify-between">
              <p className="text-xs text-ink-muted">
                Export your compiled PDF book before wiping browser storage.
              </p>
              <Button
                variant="outline"
                size="sm"
                disabled={busy || counts.lessons === 0}
                onClick={() => setClearDialogOpen(true)}
                className="rounded-full border-danger-border bg-white text-danger hover:bg-danger-soft"
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span>Clear local data</span>
              </Button>
            </div>
          </div>
        </MagicCard>
      </BlurFade>

      <Dialog open={clearDialogOpen} onOpenChange={setClearDialogOpen}>
        <DialogContent
          title="Clear local study data?"
          description="This permanently removes your saved lessons, flashcard progress, and quiz attempts from this browser. Export your compiled summaries PDF first if you want a printable copy."
        >
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Button
              variant="outline"
              size="sm"
              className="rounded-full"
              onClick={() => setClearDialogOpen(false)}
            >
              Cancel
            </Button>
            <Button
              variant="danger"
              size="sm"
              className="rounded-full"
              disabled={busy}
              onClick={() => void handleClearAll()}
            >
              Erase everything
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </PageTransition>
  );
}
