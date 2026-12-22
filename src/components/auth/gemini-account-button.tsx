"use client";

import React from "react";
import { ChevronDown, KeyRound } from "lucide-react";
import { cn } from "@/lib/utils/cn";
import { useGeminiAccount } from "./gemini-account-provider";

interface GeminiAccountButtonProps {
  className?: string;
}

export function GeminiAccountButton({ className }: GeminiAccountButtonProps) {
  const { ready, connected, selectedModel, openConnectDialog } =
    useGeminiAccount();

  if (!ready) {
    return (
      <div
        className={cn(
          "h-8 w-28 animate-pulse rounded-full bg-surface-subtle",
          className
        )}
      />
    );
  }

  if (!connected) {
    return (
      <button
        type="button"
        onClick={openConnectDialog}
        className={cn(
          "inline-flex h-8 items-center gap-1.5 rounded-full border border-accent-border bg-accent-soft px-3 text-xs font-semibold text-accent-ink transition-colors hover:bg-accent hover:text-white cursor-pointer select-none",
          className
        )}
      >
        <KeyRound className="h-3.5 w-3.5 shrink-0" />
        <span className="hidden xs:inline sm:inline">Sign in to Gemini</span>
        <span className="sm:hidden">Sign in</span>
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={openConnectDialog}
      title={`Signed in to Gemini · Active model: ${selectedModel}`}
      className={cn(
        "inline-flex h-8 max-w-[175px] sm:max-w-[210px] items-center gap-1.5 rounded-full border border-border-strong bg-surface px-2.5 text-xs font-medium text-ink transition-colors hover:border-accent-border cursor-pointer select-none",
        className
      )}
    >
      <span className="h-2 w-2 shrink-0 rounded-full bg-success" />
      <span className="truncate font-mono text-[11px]">{selectedModel}</span>
      <ChevronDown className="h-3 w-3 shrink-0 text-ink-muted" />
    </button>
  );
}
