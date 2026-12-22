"use client";

import React, { useEffect } from "react";
import { MotionConfig } from "motion/react";

/**
 * Light-only paper theme guard + accessible MotionConfig wrapper.
 * Cleans up any legacy dark class or stored dark preference from earlier visits.
 */
export function ThemeProvider({ children }: { children: React.ReactNode }) {
  useEffect(() => {
    document.documentElement.classList.remove("dark");
    document.documentElement.style.colorScheme = "light";
    try {
      window.localStorage.removeItem("aralin-theme");
    } catch {
      // Ignore storage errors
    }
  }, []);

  return <MotionConfig reducedMotion="user">{children}</MotionConfig>;
}
