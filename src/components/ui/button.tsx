"use client";

import * as React from "react";
import { cn } from "@/lib/utils/cn";

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: "primary" | "secondary" | "outline" | "ghost" | "danger";
  size?: "sm" | "md" | "lg" | "icon";
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant = "primary", size = "md", type = "button", ...props }, ref) => {
    return (
      <button
        ref={ref}
        type={type}
        className={cn(
          "inline-flex items-center justify-center gap-2 rounded-lg font-medium transition-colors duration-150 select-none cursor-pointer disabled:pointer-events-none disabled:opacity-45 active:scale-[0.985]",
          {
            "bg-accent text-white hover:bg-accent-hover shadow-[0_1px_2px_rgba(28,27,24,0.14)]":
              variant === "primary",
            "bg-surface-subtle text-ink hover:bg-surface-muted border border-border":
              variant === "secondary",
            "bg-surface text-ink border border-border-strong hover:bg-surface-subtle":
              variant === "outline",
            "bg-transparent text-ink-secondary hover:text-ink hover:bg-surface-subtle":
              variant === "ghost",
            "bg-danger text-white hover:opacity-90": variant === "danger",
          },
          {
            "h-8 px-3 text-xs": size === "sm",
            "h-10 px-4 text-sm": size === "md",
            "h-12 px-6 text-sm": size === "lg",
            "h-9 w-9 p-0": size === "icon",
          },
          className
        )}
        {...props}
      />
    );
  }
);
Button.displayName = "Button";
