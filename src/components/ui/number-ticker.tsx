"use client";

import React, { useEffect, useState } from "react";
import { animate, useReducedMotion } from "motion/react";
import { cn } from "@/lib/utils/cn";

interface NumberTickerProps {
  value: number;
  suffix?: string;
  className?: string;
}

/**
 * Smooth tabular numeral count-up (Magic UI NumberTicker pattern).
 */
export function NumberTicker({
  value,
  suffix = "",
  className,
}: NumberTickerProps) {
  const prefersReduced = useReducedMotion();
  const [display, setDisplay] = useState(value);

  useEffect(() => {
    if (prefersReduced) {
      setDisplay(value);
      return;
    }

    const controls = animate(0, value, {
      duration: 0.65,
      ease: [0.16, 1, 0.3, 1],
      onUpdate(latest) {
        setDisplay(Math.round(latest));
      },
    });
    return () => controls.stop();
  }, [value, prefersReduced]);

  return (
    <span className={cn("tabular-nums", className)}>
      {display}
      {suffix}
    </span>
  );
}
