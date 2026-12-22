"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { BookText, Search, X } from "lucide-react";
import type { SourceChunk } from "@/lib/db/types";
import { CitationPulse } from "@/components/motion/citation-pulse";
import { cn } from "@/lib/utils/cn";

interface SourcePaneProps {
  chunks: SourceChunk[];
  highlightedChunkId: string | null;
  highlightPulseKey: number;
  onClearHighlight?: () => void;
  className?: string;
}

export function SourcePane({
  chunks,
  highlightedChunkId,
  highlightPulseKey,
  onClearHighlight,
  className,
}: SourcePaneProps) {
  const [query, setQuery] = useState("");
  const chunkRefs = useRef<Record<string, HTMLDivElement | null>>({});

  useEffect(() => {
    if (!highlightedChunkId) return;
    // Clear search if the target chunk is filtered out
    const targetEl = chunkRefs.current[highlightedChunkId];
    if (!targetEl && query) {
      setQuery("");
      return;
    }
    if (targetEl) {
      targetEl.scrollIntoView({ behavior: "smooth", block: "center" });
    }
  }, [highlightedChunkId, highlightPulseKey, query]);

  const filteredChunks = useMemo(() => {
    const trimmed = query.trim().toLowerCase();
    if (!trimmed) return chunks;
    return chunks.filter(
      (c) =>
        c.id.toLowerCase().includes(trimmed) ||
        c.heading?.toLowerCase().includes(trimmed) ||
        c.text.toLowerCase().includes(trimmed)
    );
  }, [chunks, query]);

  return (
    <aside
      aria-label="Source passages"
      className={cn(
        "flex h-full flex-col rounded-2xl border border-border bg-surface-subtle/55 overflow-hidden",
        className
      )}
    >
      <div className="flex items-center justify-between gap-2 border-b border-border bg-surface/80 px-4 py-3">
        <div className="flex items-center gap-2">
          <BookText className="h-4 w-4 text-accent" />
          <h2 className="text-sm font-semibold text-ink">Source Material</h2>
          <span className="rounded-full bg-surface-subtle px-2 py-0.5 font-mono text-[11px] text-ink-muted tabular-nums">
            {chunks.length} sections
          </span>
        </div>
        {highlightedChunkId && onClearHighlight && (
          <button
            type="button"
            onClick={onClearHighlight}
            className="inline-flex items-center gap-1 rounded-md bg-highlight-soft px-2 py-0.5 font-mono text-[11px] font-medium text-highlight hover:opacity-85 cursor-pointer"
          >
            <span>[{highlightedChunkId}]</span>
            <X className="h-3 w-3" />
          </button>
        )}
      </div>

      <div className="border-b border-border bg-surface/50 px-3 py-2">
        <div className="relative">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-ink-muted" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filter passages or jump to s1..."
            className="w-full rounded-lg border border-border bg-surface py-2 sm:py-1.5 pl-8 pr-3 text-base sm:text-xs text-ink placeholder:text-ink-muted focus:border-accent focus:outline-none"
          />
        </div>
      </div>

      <div className="flex-1 space-y-3 overflow-y-auto p-3.5">
        {filteredChunks.length === 0 ? (
          <div className="rounded-xl border border-dashed border-border p-6 text-center text-xs text-ink-muted">
            No source passages match &ldquo;{query}&rdquo;.
          </div>
        ) : (
          filteredChunks.map((chunk) => {
            const isHighlighted = highlightedChunkId === chunk.id;
            return (
              <div
                key={chunk.id}
                ref={(el) => {
                  chunkRefs.current[chunk.id] = el;
                }}
              >
                <CitationPulse
                  isHighlighted={isHighlighted}
                  pulseKey={highlightPulseKey}
                  className={cn(
                    "p-3.5",
                    isHighlighted && "border-highlight"
                  )}
                >
                  <div className="mb-1.5 flex items-center gap-2">
                    <span
                      className={cn(
                        "rounded px-1.5 py-0.5 font-mono text-[11px] font-semibold",
                        isHighlighted
                          ? "bg-highlight text-white"
                          : "bg-surface-subtle text-accent-ink"
                      )}
                    >
                      {chunk.id}
                    </span>
                    {chunk.heading && (
                      <h3 className="text-xs font-semibold text-ink truncate">
                        {chunk.heading}
                      </h3>
                    )}
                  </div>
                  <p className="text-[13px] leading-[1.68] text-ink-secondary whitespace-pre-line">
                    {chunk.text}
                  </p>
                </CitationPulse>
              </div>
            );
          })
        )}
      </div>
    </aside>
  );
}
