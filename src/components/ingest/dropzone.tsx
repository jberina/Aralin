"use client";

import React, { useRef, useState } from "react";
import { motion } from "motion/react";
import { FileText, Upload, X, AlertCircle } from "lucide-react";
import { cn } from "@/lib/utils/cn";

const MAX_BYTES = 5 * 1024 * 1024;
const ACCEPTED_EXTENSIONS = [".pdf", ".txt", ".md", ".markdown"];

interface DropzoneProps {
  file: File | null;
  onFileChange: (file: File | null) => void;
  disabled?: boolean;
}

export function Dropzone({ file, onFileChange, disabled }: DropzoneProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const validateAndSelect = (candidate: File | null) => {
    setError(null);
    if (!candidate) {
      onFileChange(null);
      return;
    }

    const lower = candidate.name.toLowerCase();
    const validExt = ACCEPTED_EXTENSIONS.some((ext) => lower.endsWith(ext));
    if (!validExt) {
      setError("Unsupported format. Please choose a PDF, TXT, or Markdown (.md) file.");
      return;
    }
    if (candidate.size === 0) {
      setError("This file appears to be empty.");
      return;
    }
    if (candidate.size > MAX_BYTES) {
      setError("File exceeds the 5 MB upload cap. Try a shorter chapter or paste the notes.");
      return;
    }

    onFileChange(candidate);
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragging(false);
    if (disabled) return;
    const dropped = e.dataTransfer.files?.[0] ?? null;
    validateAndSelect(dropped);
  };

  const formatBytes = (bytes: number) => {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  };

  return (
    <div className="space-y-3">
      <motion.div
        animate={{
          scale: dragging ? 1.012 : 1,
        }}
        transition={{ type: "spring", stiffness: 360, damping: 26 }}
        onDragOver={(e) => {
          e.preventDefault();
          if (!disabled) setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={handleDrop}
        onClick={() => !disabled && inputRef.current?.click()}
        role="button"
        tabIndex={disabled ? -1 : 0}
        onKeyDown={(e) => {
          if (!disabled && (e.key === "Enter" || e.key === " ")) {
            e.preventDefault();
            inputRef.current?.click();
          }
        }}
        className={cn(
          "relative flex min-h-[176px] sm:min-h-[220px] flex-col items-center justify-center rounded-2xl border-2 border-dashed p-6 sm:p-8 text-center transition-colors select-none",
          disabled
            ? "cursor-not-allowed opacity-60 border-border bg-surface-subtle/50"
            : dragging
              ? "cursor-copy border-accent bg-accent-soft/45"
              : "cursor-pointer border-border-strong bg-surface hover:border-accent/65 hover:bg-surface-subtle/40"
        )}
      >
        <input
          ref={inputRef}
          type="file"
          accept=".pdf,.txt,.md,.markdown,application/pdf,text/plain,text/markdown"
          disabled={disabled}
          className="hidden"
          onChange={(e) => {
            validateAndSelect(e.target.files?.[0] ?? null);
            e.target.value = "";
          }}
        />

        <motion.div
          animate={{ y: dragging ? -6 : 0 }}
          transition={{ type: "spring", stiffness: 360, damping: 22 }}
          className={cn(
            "flex h-12 w-12 items-center justify-center rounded-xl border",
            dragging
              ? "border-accent bg-accent text-white"
              : "border-accent-border bg-accent-soft text-accent"
          )}
        >
          <Upload className="h-5 w-5" />
        </motion.div>

        <p className="mt-4 font-editorial text-lg sm:text-xl font-semibold tracking-[-0.02em] text-ink">
          {dragging ? (
            "Drop your study file here"
          ) : (
            <>
              <span className="sm:hidden">Tap to upload a PDF, TXT, or Markdown file</span>
              <span className="hidden sm:inline">Drop a PDF, TXT, or Markdown file</span>
            </>
          )}
        </p>
        <p className="mt-1 text-xs text-ink-secondary leading-relaxed">
          <span className="sm:hidden">Up to 5 MB (~60 PDF pages)</span>
          <span className="hidden sm:inline">
            or click to browse · up to 5 MB (~60 PDF pages / 15,000 words)
          </span>
        </p>
      </motion.div>

      {file && (
        <div className="flex w-full min-w-0 items-center justify-between gap-2.5 overflow-hidden rounded-xl border border-accent-border bg-accent-soft/35 px-3.5 py-3">
          <div className="flex min-w-0 flex-1 items-center gap-2.5">
            <FileText className="h-5 w-5 shrink-0 text-accent" />
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium text-ink">{file.name}</p>
              <p className="font-mono text-xs text-ink-muted tabular-nums">
                {formatBytes(file.size)}
              </p>
            </div>
          </div>
          {!disabled && (
            <button
              type="button"
              onClick={() => onFileChange(null)}
              aria-label="Remove selected file"
              className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-ink-muted hover:bg-surface hover:text-ink transition-colors cursor-pointer touch-manipulation"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>
      )}

      {error && (
        <div className="flex items-start gap-2 rounded-xl border border-danger-border bg-danger-soft/70 px-3.5 py-2.5 text-xs text-danger">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}
    </div>
  );
}
