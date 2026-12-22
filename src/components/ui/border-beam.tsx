import React from "react";
import { cn } from "@/lib/utils/cn";

interface BorderBeamProps {
  className?: string;
  duration?: number;
}

/**
 * Warm terracotta traveling border highlight for active generation/focus states (Magic UI pattern).
 */
export function BorderBeam({ className, duration = 6 }: BorderBeamProps) {
  return (
    <div
      aria-hidden="true"
      style={
        {
          "--beam-duration": `${duration}s`,
        } as React.CSSProperties
      }
      className={cn(
        "border-beam-ring pointer-events-none absolute inset-0 rounded-[inherit]",
        className
      )}
    />
  );
}
