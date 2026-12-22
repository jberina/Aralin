"use client";

import React from "react";
import { cn } from "@/lib/utils/cn";

interface CitationPillProps {
  sourceId: string;
  active?: boolean;
  onSelect: (sourceId: string) => void;
  className?: string;
}

export function CitationPill({
  sourceId,
  active,
  onSelect,
  className,
}: CitationPillProps) {
  return (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation();
        onSelect(sourceId);
      }}
      title={`Jump to source section ${sourceId}`}
      className={cn(
        "inline-flex items-center rounded-md border px-2 py-1 sm:px-1.5 sm:py-0.5 font-mono text-[11px] font-medium leading-none transition-colors cursor-pointer align-baseline touch-manipulation",
        active
          ? "border-highlight bg-highlight-soft text-highlight"
          : "border-accent-border/80 bg-accent-soft/75 text-accent-ink hover:bg-accent-soft hover:border-accent",
        className
      )}
    >
      [{sourceId}]
    </button>
  );
}
