"use client";

import React from "react";
import { motion } from "motion/react";
import { cn } from "@/lib/utils/cn";

export interface SegmentedOption<T extends string> {
  value: T;
  label: string;
  icon?: React.ReactNode;
}

interface SegmentedControlProps<T extends string> {
  options: SegmentedOption<T>[];
  value: T;
  onChange: (value: T) => void;
  layoutId: string;
  ariaLabel: string;
  size?: "sm" | "md";
  className?: string;
}

/**
 * Tactile spring-sliding pill switcher shared across language, filter, and theme controls.
 */
export function SegmentedControl<T extends string>({
  options,
  value,
  onChange,
  layoutId,
  ariaLabel,
  size = "sm",
  className,
}: SegmentedControlProps<T>) {
  return (
    <div
      role="radiogroup"
      aria-label={ariaLabel}
      className={cn(
        "inline-flex min-w-0 items-center rounded-full border border-border bg-white/80 p-1 shadow-[0_6px_18px_-14px_rgba(20,20,20,0.2)]",
        className
      )}
    >
      {options.map((opt) => {
        const active = opt.value === value;
        return (
          <button
            key={opt.value}
            type="button"
            role="radio"
            aria-checked={active}
            onClick={() => onChange(opt.value)}
            className={cn(
              "relative inline-flex flex-1 sm:flex-none min-w-0 whitespace-nowrap items-center justify-center gap-1.5 rounded-full font-medium transition-colors cursor-pointer select-none touch-manipulation",
              size === "sm" ? "px-2.5 sm:px-3 py-1 text-xs" : "px-3 sm:px-3.5 py-1.5 text-xs",
              active ? "text-[#f4f1ea]" : "text-ink-secondary hover:text-ink"
            )}
          >
            {active && (
              <motion.span
                layoutId={layoutId}
                transition={{ type: "spring", stiffness: 460, damping: 34 }}
                className="absolute inset-0 rounded-full bg-[#141414] shadow-xs"
              />
            )}
            <span className="relative z-10 inline-flex items-center gap-1.5">
              {opt.icon}
              <span>{opt.label}</span>
            </span>
          </button>
        );
      })}
    </div>
  );
}
