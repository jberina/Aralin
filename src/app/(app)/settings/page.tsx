"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  Download,
  FileText,
  HardDrive,
  KeyRound,
  Languages,
  Loader2,
  Monitor,
  Moon,
  SlidersHorizontal,
  Sun,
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
import { useTheme, type ThemeMode } from "@/components/layout/theme-provider";
import { PageTransition } from "@/components/motion/page-transition";
import { SegmentedControl } from "@/components/motion/segmented-control";
import { NumberTicker } from "@/components/ui/number-ticker";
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
  const { theme, setTheme } = useTheme();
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

  const handleThemeChange = async (mode: ThemeMode) => {
    setTheme(mode);
    await updateUserPreferences({ theme: mode });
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
    <PageTransition className="mx-auto max-w-3xl space-y-6 sm:space-y-8 px-4 py-6 sm:px-6 sm:py-10">
      <div className="space-y-1.5">
        <h1 className="font-display text-3xl sm:text-4xl font-semibold tracking-[-0.02em] text-ink">
          Settings and export
        </h1>
        <p className="text-sm text-ink-secondary">
          Manage your Gemini, Claude, or Local AI setup, study preferences, and
          compiled PDF study exports.
        </p>
      </div>

      {/* Unified AI Provider & Model Card */}
      <section className="rounded-2xl border border-border bg-surface p-5 sm:p-6 paper-shadow space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <KeyRound className="h-4 w-4 text-accent" />
            <h2 className="font-display text-xl font-semibold text-ink">
              AI account and model
            </h2>
          </div>
          <Badge variant={connected ? "success" : "highlight"}>
            {connected ? activeProviderLabel : "Not configured"}
          </Badge>
        </div>

        <p className="text-xs leading-relaxed text-ink-secondary">
          {connected
            ? `Currently generating lessons and grading with ${activeProviderLabel} (${activeModelLabel}). Switch between Gemini, Claude, Browser WebGPU, Ollama, or Instant Extractive anytime.`
            : "Connect a Gemini or Claude account, or turn on Local AI (WebGPU, Ollama, or Instant Extractive) to create lessons."}
        </p>

        <div>
          <Button size="sm" variant="secondary" onClick={openConnectDialog}>
            <SlidersHorizontal className="h-3.5 w-3.5" />
            <span>
              {connected ? "Manage AI accounts and models" : "Choose AI provider"}
            </span>
          </Button>
        </div>
      </section>

      {/* Study Preferences */}
      <section className="rounded-2xl border border-border bg-surface p-5 sm:p-6 paper-shadow space-y-6">
        <h2 className="font-display text-xl font-semibold text-ink">
          Preferences
        </h2>

        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-0.5">
            <div className="flex items-center gap-2 text-sm font-medium text-ink">
              <Languages className="h-4 w-4 text-accent" />
              <span>Default output language</span>
            </div>
            <p className="text-xs text-ink-secondary">
              Used for newly created summaries, flashcards, and quizzes.
            </p>
          </div>

          <SegmentedControl
            ariaLabel="Default output language"
            layoutId="settings-default-lang"
            size="md"
            value={defaultLanguage}
            onChange={(val) => void handleLanguageChange(val)}
            options={[
              { value: "en", label: "English (EN)" },
              { value: "fil", label: "Filipino (FIL)" },
            ]}
          />
        </div>

        <hr className="border-border" />

        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-0.5">
            <p className="text-sm font-medium text-ink">Appearance</p>
            <p className="text-xs text-ink-secondary">
              Switch between warm paper light mode and charcoal dark mode.
            </p>
          </div>

          <SegmentedControl
            ariaLabel="Surface appearance"
            layoutId="settings-theme"
            size="md"
            value={theme}
            onChange={(val) => void handleThemeChange(val)}
            options={[
              {
                value: "light",
                label: "Paper",
                icon: <Sun className="h-3.5 w-3.5" />,
              },
              {
                value: "dark",
                label: "Charcoal",
                icon: <Moon className="h-3.5 w-3.5" />,
              },
              {
                value: "system",
                label: "System",
                icon: <Monitor className="h-3.5 w-3.5" />,
              },
            ]}
          />
        </div>
      </section>

      {/* Browser Storage & Compiled All-Topics Summary PDF */}
      <section className="rounded-2xl border border-border bg-surface p-5 sm:p-6 paper-shadow space-y-6">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <HardDrive className="h-5 w-5 text-success" />
            <h2 className="font-display text-xl font-semibold text-ink">
              Study library and PDF export
            </h2>
          </div>
          <span className="font-mono text-xs text-ink-muted">IndexedDB</span>
        </div>

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {[
            { label: "Lessons", value: counts.lessons },
            { label: "Flashcards", value: counts.flashcards },
            { label: "Card reviews", value: counts.reviewLogs },
            { label: "Quiz attempts", value: counts.quizAttempts },
          ].map((item) => (
            <div
              key={item.label}
              className="rounded-xl border border-border bg-surface-subtle/60 px-4 py-3"
            >
              <p className="font-mono text-2xl font-bold text-ink tabular-nums">
                <NumberTicker value={item.value} />
              </p>
              <p className="mt-0.5 text-xs text-ink-secondary">{item.label}</p>
            </div>
          ))}
        </div>

        <div className="space-y-4 border-t border-border pt-5">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="space-y-0.5">
              <div className="flex items-center gap-2 text-sm font-medium text-ink">
                <FileText className="h-4 w-4 text-accent" />
                <span>Export all topic summaries as PDF</span>
              </div>
              <p className="text-xs text-ink-secondary">
                Compiles a printable A4 study book with a table of contents and
                every lesson&apos;s overview, cited sections, definitions, and
                exam notes.
              </p>
            </div>
            <Button
              variant="primary"
              size="sm"
              disabled={exportingPdf || counts.lessons === 0}
              onClick={() => void handleExportAllPdf()}
            >
              {exportingPdf ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Download className="h-4 w-4" />
              )}
              <span>Export PDF</span>
            </Button>
          </div>

          <hr className="border-border" />

          <div className="flex items-center justify-end">
            <Button
              variant="outline"
              size="sm"
              disabled={busy || counts.lessons === 0}
              onClick={() => setClearDialogOpen(true)}
              className="border-danger-border text-danger hover:bg-danger-soft"
            >
              <Trash2 className="h-4 w-4" />
              <span>Clear local data</span>
            </Button>
          </div>
        </div>
      </section>

      <Dialog open={clearDialogOpen} onOpenChange={setClearDialogOpen}>
        <DialogContent
          title="Clear local study data?"
          description="This permanently removes your saved lessons, flashcard progress, and quiz attempts from this browser. Export your summaries PDF first if you want a printable copy."
        >
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setClearDialogOpen(false)}
            >
              Cancel
            </Button>
            <Button
              variant="danger"
              size="sm"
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
