"use client";

import React from "react";
import { motion } from "motion/react";
import { cn } from "@/lib/utils/cn";

interface CitationPulseProps {
  isHighlighted: boolean;
  pulseKey: number;
  children: React.ReactNode;
  className?: string;
}

/**
 * Triggers a warm editorial amber highlight sweep when a user jumps to a source chunk.
 */
export function CitationPulse({
  isHighlighted,
  pulseKey,
  children,
  className,
}: CitationPulseProps) {
  return (
    <motion.div
      key={isHighlighted ? `active-${pulseKey}` : "idle"}
      initial={
        isHighlighted
          ? {
              backgroundColor: "var(--highlight-soft)",
              boxShadow: "0 0 0 2px var(--highlight-ring)",
            }
          : false
      }
      animate={
        isHighlighted
          ? {
              backgroundColor: [
                "var(--highlight-soft)",
                "var(--highlight-soft)",
                "var(--surface)",
              ],
              boxShadow: [
                "0 0 0 2px var(--highlight-ring)",
                "0 0 0 2px var(--highlight-ring)",
                "0 0 0 0px transparent",
              ],
            }
          : {
              backgroundColor: "var(--surface)",
              boxShadow: "0 0 0 0px transparent",
            }
      }
      transition={{ duration: 2.1, times: [0, 0.45, 1], ease: "easeOut" }}
      className={cn("rounded-xl border border-border transition-colors", className)}
    >
      {children}
    </motion.div>
  );
}
