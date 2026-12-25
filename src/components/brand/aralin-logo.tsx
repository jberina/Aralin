import React from "react";
import { cn } from "@/lib/utils/cn";

interface AralinLogoProps {
  showWordmark?: boolean;
  size?: "sm" | "md" | "lg";
  className?: string;
}

/**
 * Minimalist academic colophon mark for Aralin:
 * An unboxed open folio — solid charcoal ink left leaf paired with a
 * structured right leaf and a single terracotta citation rule, inspired by
 * Swiss university press emblems.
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
        viewBox="0 0 32 32"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        className={cn(iconDimensions, "shrink-0")}
      >
        {/* Left folio leaf — solid archival ink */}
        <path
          d="M3.5 7.2C8.1 6.3 12.3 7.3 15 9.8V25.2C12.3 23.1 8.1 22.3 3.5 23.1V7.2Z"
          className="fill-ink"
        />

        {/* Right folio leaf — crisp open page frame */}
        <path
          d="M27.7 8.1C23.5 7.4 19.7 8.3 17.3 10.4V24.1C19.8 22.4 23.6 21.7 27.7 22.4V8.1Z"
          className="fill-bg stroke-ink"
          strokeWidth="1.65"
          strokeLinejoin="miter"
        />

        {/* Single terracotta citation rule on the right leaf */}
        <path
          d="M19.8 14.1L25.1 13.4"
          className="stroke-accent"
          strokeWidth="1.9"
          strokeLinecap="butt"
        />

        {/* Secondary ink text rule */}
        <path
          d="M19.8 17.9L23.7 17.4"
          className="stroke-ink/65"
          strokeWidth="1.45"
          strokeLinecap="butt"
        />
      </svg>

      {showWordmark && (
        <span
          className={cn(
            "font-editorial font-semibold tracking-[-0.03em] text-ink leading-none",
            wordmarkSize
          )}
        >
          Aralin
        </span>
      )}
    </span>
  );
}
