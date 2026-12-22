"use client";

import React from "react";
import { cn } from "@/lib/utils/cn";

interface ShimmerButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  size?: "md" | "lg";
}

/**
 * Tactile warm-terracotta editorial CTA with a subtle light sheen sweep (Magic UI pattern).
 */
export const ShimmerButton = React.forwardRef<
  HTMLButtonElement,
  ShimmerButtonProps
>(({ className, size = "lg", children, type = "button", ...props }, ref) => {
  return (
    <button
      ref={ref}
      type={type}
      className={cn(
        "group relative inline-flex items-center justify-center gap-2 overflow-hidden rounded-xl bg-accent font-medium text-white shadow-[0_2px_6px_rgba(184,74,39,0.22),inset_0_1px_0_rgba(255,255,255,0.2)] transition-all duration-150 select-none cursor-pointer hover:bg-accent-hover active:scale-[0.985] disabled:pointer-events-none disabled:opacity-45",
        size === "lg" ? "h-12 px-6 text-sm" : "h-10 px-4 text-sm",
        className
      )}
      {...props}
    >
      <span
        aria-hidden="true"
        className="shimmer-sheen pointer-events-none absolute inset-y-0 -left-1/2 w-1/2 -skew-x-12 bg-gradient-to-r from-transparent via-white/25 to-transparent"
      />
      <span className="relative z-10 inline-flex items-center gap-2">
        {children}
      </span>
    </button>
  );
});
ShimmerButton.displayName = "ShimmerButton";
