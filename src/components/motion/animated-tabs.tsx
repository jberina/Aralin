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
        "flex items-center gap-1 border-b border-border w-full overflow-x-auto",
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
              "relative inline-flex shrink-0 whitespace-nowrap items-center gap-2 px-3.5 py-2.5 text-sm font-medium transition-colors cursor-pointer select-none touch-manipulation",
              isActive
                ? "text-ink"
                : "text-ink-muted hover:text-ink-secondary"
            )}
          >
            {tab.icon}
            <span>{tab.label}</span>
            {typeof tab.count === "number" && (
              <span
                className={cn(
                  "rounded-full px-1.5 py-0.5 font-mono text-[11px] tabular-nums transition-colors",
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
                className="absolute inset-x-1 -bottom-[1px] h-[2px] rounded-full bg-accent"
              />
            )}
          </button>
        );
      })}
    </div>
  );
}
