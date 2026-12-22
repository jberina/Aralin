"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  Download,
  HardDrive,
  Languages,
  Monitor,
  Moon,
  RotateCcw,
  Sun,
  Trash2,
  Upload,
} from "lucide-react";
import type { LanguageCode, WorkspaceBackupPayload } from "@/lib/db/types";
import {
  clearAllLocalData,
  ensureSampleLessonsSeeded,
  exportWorkspaceBackup,
  getUserPreferences,
  importWorkspaceBackup,
  updateUserPreferences,
} from "@/lib/db/repository";
import { getAralinDb } from "@/lib/db/indexeddb";
import { useTheme, type ThemeMode } from "@/components/layout/theme-provider";
import { PageTransition } from "@/components/motion/page-transition";
import { Button } from "@/components/ui/button";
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
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [defaultLanguage, setDefaultLanguage] = useState<LanguageCode>("en");
  const [counts, setCounts] = useState<StorageCounts>({
    lessons: 0,
    flashcards: 0,
    quizAttempts: 0,
    reviewLogs: 0,
  });
  const [importMode, setImportMode] = useState<"merge" | "replace">("merge");
  const [clearDialogOpen, setClearDialogOpen] = useState(false);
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

  const handleExportBackup = async () => {
    setBusy(true);
    try {
      const payload = await exportWorkspaceBackup();
      const blob = new Blob([JSON.stringify(payload, null, 2)], {
        type: "application/json",
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `aralin-backup-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);

      toast({
        title: "Workspace backup exported",
        description: `Saved ${payload.lessons.length} lessons and ${payload.flashcards.length} flashcards as JSON.`,
        tone: "success",
      });
    } catch (err) {
      toast({
        title: "Backup export failed",
        description: err instanceof Error ? err.message : "Could not export JSON.",
        tone: "error",
      });
    } finally {
      setBusy(false);
    }
  };

  const handleImportFile = async (file: File | null) => {
    if (!file) return;
    setBusy(true);
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as WorkspaceBackupPayload;
      const result = await importWorkspaceBackup(parsed, importMode);
      await refreshStats();
      toast({
        title: "Backup restored",
        description: `Imported ${result.lessonCount} lessons and ${result.cardCount} flashcards (${importMode} mode).`,
        tone: "success",
      });
    } catch (err) {
      toast({
        title: "Import failed",
        description:
          err instanceof Error
            ? err.message
            : "The selected file is not a valid Aralin JSON backup.",
        tone: "error",
      });
    } finally {
      setBusy(false);
    }
  };

  const handleRestoreSamples = async () => {
    setBusy(true);
    try {
      await ensureSampleLessonsSeeded(true);
      await refreshStats();
      toast({
        title: "Sample lessons restored",
        description: "Preloaded English & Filipino sample lessons are ready.",
        tone: "success",
      });
    } finally {
      setBusy(false);
    }
  };

  const handleClearAll = async (reseedSamples: boolean) => {
    setBusy(true);
    try {
      await clearAllLocalData(reseedSamples);
      await refreshStats();
      setClearDialogOpen(false);
      toast({
        title: reseedSamples
          ? "Local data reset to defaults"
          : "All local data cleared",
        description: reseedSamples
          ? "Custom lessons cleared and sample lessons restored."
          : "IndexedDB tables have been emptied.",
      });
    } finally {
      setBusy(false);
    }
  };

  return (
    <PageTransition className="mx-auto max-w-3xl space-y-8 px-4 py-7 sm:px-6 sm:py-10">
      <div className="space-y-1.5">
        <h1 className="font-display text-3xl sm:text-4xl font-semibold tracking-[-0.02em] text-ink">
          Settings &amp; Local Backup
        </h1>
        <p className="text-sm text-ink-secondary">
          Aralin runs purely local-first in your browser&apos;s IndexedDB. Export
          JSON backups anytime to move between devices.
        </p>
      </div>

      {/* Study Preferences */}
      <section className="rounded-2xl border border-border bg-surface p-6 paper-shadow space-y-6">
        <h2 className="font-display text-xl font-semibold text-ink">
          Preferences
        </h2>

        {/* Default Language */}
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-0.5">
            <div className="flex items-center gap-2 text-sm font-medium text-ink">
              <Languages className="h-4 w-4 text-accent" />
              <span>Default Output Language</span>
            </div>
            <p className="text-xs text-ink-secondary">
              Used for newly generated summaries, flashcards, and quizzes (strict
              English or natural academic Filipino).
            </p>
          </div>

          <div className="inline-flex rounded-xl border border-border bg-bg/60 p-1 shrink-0">
            {(
              [
                { code: "en", label: "English (EN)" },
                { code: "fil", label: "Filipino (FIL)" },
              ] as const
            ).map((opt) => (
              <button
                key={opt.code}
                type="button"
                onClick={() => void handleLanguageChange(opt.code)}
                className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                  defaultLanguage === opt.code
                    ? "bg-accent text-white"
                    : "text-ink-secondary hover:text-ink"
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        <hr className="border-border" />

        {/* Theme Switcher */}
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-0.5">
            <p className="text-sm font-medium text-ink">Surface Appearance</p>
            <p className="text-xs text-ink-secondary">
              Switch between warm rag paper and deep warm charcoal.
            </p>
          </div>

          <div className="inline-flex rounded-xl border border-border bg-bg/60 p-1 shrink-0">
            {(
              [
                { id: "light", label: "Paper", icon: Sun },
                { id: "dark", label: "Charcoal", icon: Moon },
                { id: "system", label: "System", icon: Monitor },
              ] as const
            ).map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => void handleThemeChange(item.id)}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                    theme === item.id
                      ? "bg-accent text-white"
                      : "text-ink-secondary hover:text-ink"
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* Local Storage & JSON Backup */}
      <section className="rounded-2xl border border-border bg-surface p-6 paper-shadow space-y-6">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <HardDrive className="h-5 w-5 text-success" />
            <h2 className="font-display text-xl font-semibold text-ink">
              Local Storage &amp; Portable Backup
            </h2>
          </div>
          <span className="font-mono text-xs text-ink-muted">IndexedDB</span>
        </div>

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {[
            { label: "Lessons", value: counts.lessons },
            { label: "Flashcards", value: counts.flashcards },
            { label: "FSRS Reviews", value: counts.reviewLogs },
            { label: "Quiz Attempts", value: counts.quizAttempts },
          ].map((item) => (
            <div
              key={item.label}
              className="rounded-xl border border-border bg-surface-subtle/60 px-4 py-3"
            >
              <p className="font-mono text-2xl font-bold text-ink tabular-nums">
                {item.value}
              </p>
              <p className="mt-0.5 text-xs text-ink-secondary">{item.label}</p>
            </div>
          ))}
        </div>

        {/* Export / Import Controls */}
        <div className="space-y-4 border-t border-border pt-5">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="text-sm font-medium text-ink">Export Workspace JSON</p>
              <p className="text-xs text-ink-secondary">
                Downloads all lessons, flashcards, FSRS scheduling states, and
                quiz history in a portable JSON file.
              </p>
            </div>
            <Button
              variant="secondary"
              size="sm"
              disabled={busy}
              onClick={() => void handleExportBackup()}
            >
              <Download className="h-4 w-4" />
              <span>Export JSON</span>
            </Button>
          </div>

          <hr className="border-border" />

          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="space-y-1.5">
              <p className="text-sm font-medium text-ink">Import Workspace JSON</p>
              <div className="flex items-center gap-3 text-xs text-ink-secondary">
                <label className="inline-flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="radio"
                    name="import-mode"
                    checked={importMode === "merge"}
                    onChange={() => setImportMode("merge")}
                    className="accent-accent"
                  />
                  <span>Merge with existing</span>
                </label>
                <label className="inline-flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="radio"
                    name="import-mode"
                    checked={importMode === "replace"}
                    onChange={() => setImportMode("replace")}
                    className="accent-accent"
                  />
                  <span>Replace library</span>
                </label>
              </div>
            </div>

            <div>
              <input
                ref={fileInputRef}
                type="file"
                accept="application/json,.json"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0] ?? null;
                  e.target.value = "";
                  void handleImportFile(f);
                }}
              />
              <Button
                variant="outline"
                size="sm"
                disabled={busy}
                onClick={() => fileInputRef.current?.click()}
              >
                <Upload className="h-4 w-4" />
                <span>Import JSON</span>
              </Button>
            </div>
          </div>

          <hr className="border-border" />

          <div className="flex flex-wrap items-center justify-between gap-3">
            <Button
              variant="ghost"
              size="sm"
              disabled={busy}
              onClick={() => void handleRestoreSamples()}
            >
              <RotateCcw className="h-4 w-4" />
              <span>Restore Sample Lessons</span>
            </Button>

            <Button
              variant="outline"
              size="sm"
              disabled={busy}
              onClick={() => setClearDialogOpen(true)}
              className="border-danger-border text-danger hover:bg-danger-soft"
            >
              <Trash2 className="h-4 w-4" />
              <span>Clear Local Data</span>
            </Button>
          </div>
        </div>
      </section>

      <Dialog open={clearDialogOpen} onOpenChange={setClearDialogOpen}>
        <DialogContent
          title="Clear local study data?"
          description="This permanently removes your saved lessons, FSRS card progress, and quiz attempts from this browser. Export a JSON backup first if you want to keep them."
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
              variant="secondary"
              size="sm"
              disabled={busy}
              onClick={() => void handleClearAll(true)}
            >
              Reset &amp; Keep Samples
            </Button>
            <Button
              variant="danger"
              size="sm"
              disabled={busy}
              onClick={() => void handleClearAll(false)}
            >
              Erase Everything
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </PageTransition>
  );
}
