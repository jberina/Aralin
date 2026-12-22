"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  Download,
  HardDrive,
  KeyRound,
  Languages,
  LogOut,
  Monitor,
  Moon,
  RotateCcw,
  SlidersHorizontal,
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
import { useGeminiAccount } from "@/components/auth/gemini-account-provider";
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
    accountLabel,
    selectedModel,
    models,
    openConnectDialog,
    disconnect,
  } = useGeminiAccount();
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
        description:
          err instanceof Error ? err.message : "Could not export JSON.",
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
        description: "English and Filipino sample lessons are ready.",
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
          : "All saved tables in this browser have been emptied.",
      });
    } finally {
      setBusy(false);
    }
  };

  return (
    <PageTransition className="mx-auto max-w-3xl space-y-6 sm:space-y-8 px-4 py-6 sm:px-6 sm:py-10">
      <div className="space-y-1.5">
        <h1 className="font-display text-3xl sm:text-4xl font-semibold tracking-[-0.02em] text-ink">
          Settings and backup
        </h1>
        <p className="text-sm text-ink-secondary">
          Manage your Gemini account, active model, language preference, and
          local JSON backups.
        </p>
      </div>

      {/* Gemini Account & Universal Model Selector */}
      <section className="rounded-2xl border border-border bg-surface p-5 sm:p-6 paper-shadow space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <KeyRound className="h-4 w-4 text-accent" />
            <h2 className="font-display text-xl font-semibold text-ink">
              Gemini account and model
            </h2>
          </div>
          <Badge variant={connected ? "success" : "highlight"}>
            {connected ? "Connected" : "Sign in required"}
          </Badge>
        </div>

        {connected ? (
          <div className="space-y-4">
            <div className="rounded-xl border border-border bg-surface-subtle/60 p-4 text-xs space-y-1">
              <p className="font-semibold text-ink">
                {accountLabel || "Gemini account"}
              </p>
              <p className="text-ink-secondary">
                Active model:{" "}
                <span className="font-mono font-medium text-accent-ink">
                  {selectedModel}
                </span>{" "}
                ({models.length} models loaded from your account)
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2.5">
              <Button size="sm" variant="secondary" onClick={openConnectDialog}>
                <SlidersHorizontal className="h-3.5 w-3.5" />
                <span>Switch model or account</span>
              </Button>
              <Button
                size="sm"
                variant="outline"
                onClick={() => {
                  disconnect();
                  toast({
                    title: "Signed out of Gemini",
                    description: "Credentials removed from this browser.",
                  });
                }}
              >
                <LogOut className="h-3.5 w-3.5" />
                <span>Sign out</span>
              </Button>
            </div>
          </div>
        ) : (
          <div className="space-y-3">
            <p className="text-xs leading-relaxed text-ink-secondary">
              Connect your Gemini account to create custom lessons and pick from
              all available Gemini or Gemma models on your account.
            </p>
            <Button size="sm" onClick={openConnectDialog}>
              <KeyRound className="h-3.5 w-3.5" />
              <span>Sign in to Gemini</span>
            </Button>
          </div>
        )}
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

      {/* Local Storage & JSON Backup */}
      <section className="rounded-2xl border border-border bg-surface p-5 sm:p-6 paper-shadow space-y-6">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <HardDrive className="h-5 w-5 text-success" />
            <h2 className="font-display text-xl font-semibold text-ink">
              Browser storage and backup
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
            <div>
              <p className="text-sm font-medium text-ink">Export backup JSON</p>
              <p className="text-xs text-ink-secondary">
                Downloads all lessons, flashcards, review schedules, and quiz
                history in one JSON file.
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
              <p className="text-sm font-medium text-ink">Import backup JSON</p>
              <div className="flex flex-wrap items-center gap-3 text-xs text-ink-secondary">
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
              <span>Restore sample lessons</span>
            </Button>

            <Button
              variant="outline"
              size="sm"
              disabled={busy}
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
          description="This permanently removes your saved lessons, flashcard progress, and quiz attempts from this browser. Export a JSON backup first if you want to keep them."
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
              Reset and keep samples
            </Button>
            <Button
              variant="danger"
              size="sm"
              disabled={busy}
              onClick={() => void handleClearAll(false)}
            >
              Erase everything
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </PageTransition>
  );
}
