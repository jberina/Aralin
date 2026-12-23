"use client";

import React from "react";
import { motion, useReducedMotion } from "motion/react";
import { cn } from "@/lib/utils/cn";

interface BlurFadeProps {
  children: React.ReactNode;
  className?: string;
  delay?: number;
  duration?: number;
  yOffset?: number;
}

/**
 * Exponential blur-to-sharp entrance (Magic UI BlurFade adapted to editorial rhythm).
 * Starts near-visible so content is readable even before hydration.
 */
export function BlurFade({
  children,
  className,
  delay = 0,
  duration = 0.42,
  yOffset = 8,
}: BlurFadeProps) {
  const prefersReduced = useReducedMotion();

  if (prefersReduced) {
    return <div className={cn("min-w-0", className)}>{children}</div>;
  }

  return (
    <motion.div
      initial={{ opacity: 0.01, y: yOffset, filter: "blur(5px)" }}
      animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
      transition={{
        delay,
        duration,
        ease: [0.16, 1, 0.3, 1],
      }}
      className={cn("min-w-0", className)}
    >
      {children}
    </motion.div>
  );
}
