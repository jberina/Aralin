import React from "react";
import { cn } from "@/lib/utils/cn";

interface AralinLogoProps {
  showWordmark?: boolean;
  size?: "sm" | "md" | "lg";
  className?: string;
}

/**
 * Bespoke Aralin editorial brand emblem:
 * An architectural folded page + terracotta bookmark apex forming a stylized "A".
 */
export function AralinLogo({
  showWordmark = true,
  size = "md",
  className,
}: AralinLogoProps) {
  const iconDimensions =
    size === "sm" ? "h-7 w-7" : size === "lg" ? "h-11 w-11" : "h-8 w-8";
  const wordmarkSize =
    size === "sm"
      ? "text-lg"
      : size === "lg"
        ? "text-2xl"
        : "text-[21px]";

  return (
    <span className={cn("inline-flex items-center gap-2.5 select-none", className)}>
      <svg
        viewBox="0 0 40 40"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        className={cn(iconDimensions, "shrink-0")}
      >
        {/* Warm archival square seal */}
        <rect
          x="1.5"
          y="1.5"
          width="37"
          height="37"
          rx="10"
          className="fill-surface stroke-border-strong"
          strokeWidth="1.5"
        />
        {/* Subtle left study page fold */}
        <path
          d="M11 29.5L18.5 10.5H21.5L29 29.5"
          className="stroke-ink"
          strokeWidth="2.4"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        {/* Terracotta bookmark bar crossing the A & dipping like a study ribbon */}
        <path
          d="M14.2 22.8H25.8"
          className="stroke-accent"
          strokeWidth="2.4"
          strokeLinecap="round"
        />
        {/* Terracotta bookmark apex pennant */}
        <path
          d="M27.5 6.5V15.5L30.5 13.2L33.5 15.5V6.5H27.5Z"
          className="fill-accent"
        />
      </svg>

      {showWordmark && (
        <span
          className={cn(
            "font-display font-semibold tracking-[-0.025em] text-ink leading-none",
            wordmarkSize
          )}
        >
          Aralin
        </span>
      )}
    </span>
  );
}
