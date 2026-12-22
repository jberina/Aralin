"use client";

import React, { useRef } from "react";
import { motion, useMotionValue, useSpring, useTransform } from "motion/react";
import { cn } from "@/lib/utils/cn";

interface SpringCardProps {
  isFlipped: boolean;
  onFlip: () => void;
  front: React.ReactNode;
  back: React.ReactNode;
  className?: string;
  enableHoverTilt?: boolean;
  ariaLabel?: string;
}

/**
 * 3D Y-axis spring flip card (stiffness: 280, damping: 24) with subtle pointer-tracked tilt.
 */
export function SpringCard({
  isFlipped,
  onFlip,
  front,
  back,
  className,
  enableHoverTilt = true,
  ariaLabel = "Flip flashcard",
}: SpringCardProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const pointerX = useMotionValue(0);
  const pointerY = useMotionValue(0);

  const tiltX = useSpring(useTransform(pointerY, [-0.5, 0.5], [4.5, -4.5]), {
    stiffness: 260,
    damping: 26,
  });
  const tiltY = useSpring(useTransform(pointerX, [-0.5, 0.5], [-5.5, 5.5]), {
    stiffness: 260,
    damping: 26,
  });

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!enableHoverTilt || !containerRef.current) return;
    const rect = containerRef.current.getBoundingClientRect();
    const x = (e.clientX - rect.left) / rect.width - 0.5;
    const y = (e.clientY - rect.top) / rect.height - 0.5;
    pointerX.set(x);
    pointerY.set(y);
  };

  const handleMouseLeave = () => {
    pointerX.set(0);
    pointerY.set(0);
  };

  return (
    <div
      ref={containerRef}
      onMouseMove={handleMouseMove}
      onMouseLeave={handleMouseLeave}
      style={{ perspective: 1300 }}
      className={cn("relative w-full select-none", className)}
    >
      <motion.div
        role="button"
        tabIndex={0}
        aria-label={ariaLabel}
        aria-pressed={isFlipped}
        onClick={onFlip}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            onFlip();
          }
        }}
        style={{
          rotateX: enableHoverTilt ? tiltX : 0,
          rotateY: enableHoverTilt ? tiltY : 0,
          transformStyle: "preserve-3d",
        }}
        className="relative h-full w-full cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-4 focus-visible:ring-offset-bg rounded-2xl"
      >
        <motion.div
          animate={{ rotateY: isFlipped ? 180 : 0 }}
          transition={{
            type: "spring",
            stiffness: 280,
            damping: 24,
            mass: 0.9,
          }}
          style={{ transformStyle: "preserve-3d" }}
          className="relative h-full w-full"
        >
          {/* Front Face */}
          <div className="backface-hidden absolute inset-0 rounded-2xl border border-border bg-surface card-shadow overflow-hidden">
            {front}
          </div>

          {/* Back Face */}
          <div
            style={{ transform: "rotateY(180deg)" }}
            className="backface-hidden absolute inset-0 rounded-2xl border border-accent-border bg-surface card-shadow overflow-hidden"
          >
            {back}
          </div>
        </motion.div>
      </motion.div>
    </div>
  );
}
