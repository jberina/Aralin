"use client";

import React from "react";
import { ChevronDown, KeyRound } from "lucide-react";
import { cn } from "@/lib/utils/cn";
import { useAiAccount } from "./gemini-account-provider";

interface GeminiAccountButtonProps {
  className?: string;
}

export function GeminiAccountButton({ className }: GeminiAccountButtonProps) {
  const {
    ready,
    connected,
    activeProviderLabel,
    activeModelLabel,
    openConnectDialog,
  } = useAiAccount();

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
        <span className="hidden sm:inline">Connect AI</span>
        <span className="sm:hidden">AI</span>
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={openConnectDialog}
      title={`${activeProviderLabel} · ${activeModelLabel}`}
      className={cn(
        "inline-flex h-8 max-w-[155px] sm:max-w-[230px] items-center gap-1.5 rounded-full border border-border-strong bg-white/85 px-2.5 text-xs font-medium text-ink transition-colors hover:border-accent-border cursor-pointer select-none",
        className
      )}
    >
      <span className="h-2 w-2 shrink-0 rounded-full bg-success" />
      <span className="hidden sm:inline text-[11px] font-semibold text-ink-secondary shrink-0">
        {activeProviderLabel}
      </span>
      <span className="truncate font-mono text-[11px]">{activeModelLabel}</span>
      <ChevronDown className="h-3 w-3 shrink-0 text-ink-muted" />
    </button>
  );
}
