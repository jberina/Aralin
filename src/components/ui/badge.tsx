import * as React from "react";
import { cn } from "@/lib/utils/cn";

export interface BadgeProps extends React.HTMLAttributes<HTMLSpanElement> {
  variant?: "default" | "accent" | "success" | "highlight" | "danger" | "outline";
}

export function Badge({
  className,
  variant = "default",
  ...props
}: BadgeProps) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-medium tracking-tight border",
        {
          "bg-surface-subtle text-ink-secondary border-border":
            variant === "default",
          "bg-accent-soft text-accent-ink border-accent-border":
            variant === "accent",
          "bg-success-soft text-success border-success-border":
            variant === "success",
          "bg-highlight-soft text-highlight border-highlight/30":
            variant === "highlight",
          "bg-danger-soft text-danger border-danger-border":
            variant === "danger",
          "bg-transparent text-ink-secondary border-border-strong":
            variant === "outline",
        },
        className
      )}
      {...props}
    />
  );
}
