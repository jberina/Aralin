"use client";

import React from "react";
import { motion } from "motion/react";
import { cn } from "@/lib/utils/cn";

export interface AnimatedTabOption<T extends string> {
  id: T;
  label: string;
  count?: number;
  icon?: React.ReactNode;
}

interface AnimatedTabsProps<T extends string> {
  tabs: AnimatedTabOption<T>[];
  activeTab: T;
  onChange: (tab: T) => void;
  layoutId?: string;
  className?: string;
}

export function AnimatedTabs<T extends string>({
  tabs,
  activeTab,
  onChange,
  layoutId = "aralin-study-tab-indicator",
  className,
}: AnimatedTabsProps<T>) {
  return (
    <div
      role="tablist"
      className={cn(
        "flex w-full min-w-0 items-center border-b border-border overflow-x-auto sm:gap-1",
        className
      )}
    >
      {tabs.map((tab) => {
        const isActive = tab.id === activeTab;
        return (
          <button
            key={tab.id}
            role="tab"
            type="button"
            aria-selected={isActive}
            onClick={() => onChange(tab.id)}
            className={cn(
              "relative inline-flex flex-1 sm:flex-none shrink-0 whitespace-nowrap items-center justify-center gap-1.5 sm:gap-2 px-2.5 sm:px-4 py-2.5 text-xs sm:text-sm font-medium transition-colors cursor-pointer select-none touch-manipulation",
              isActive
                ? "text-ink"
                : "text-ink-muted hover:text-ink-secondary"
            )}
          >
            <span className="shrink-0">{tab.icon}</span>
            <span>{tab.label}</span>
            {typeof tab.count === "number" && (
              <span
                className={cn(
                  "rounded-full px-1.5 py-0.5 font-mono text-[10px] sm:text-[11px] tabular-nums transition-colors",
                  isActive
                    ? "bg-accent-soft text-accent-ink"
                    : "bg-surface-subtle text-ink-muted"
                )}
              >
                {tab.count}
              </span>
            )}
            {isActive && (
              <motion.span
                layoutId={layoutId}
                transition={{ type: "spring", stiffness: 420, damping: 34 }}
                className="pointer-events-none absolute inset-x-1.5 bottom-0 h-[2.5px] rounded-full bg-accent"
              />
            )}
          </button>
        );
      })}
    </div>
  );
}
