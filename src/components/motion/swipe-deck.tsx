"use client";

import React from "react";
import {
  AnimatePresence,
  motion,
  useMotionValue,
  useTransform,
  type PanInfo,
} from "motion/react";
import type { StudyRating } from "@/lib/fsrs/scheduler";

interface SwipeDeckProps<T extends { id: string }> {
  currentItem: T;
  nextItem?: T;
  exitDirection: "left" | "right" | "up" | null;
  canSwipe: boolean;
  onSwipeRate: (rating: StudyRating) => void;
  renderCurrent: (item: T) => React.ReactNode;
  renderPeek?: (item: T) => React.ReactNode;
}

const SWIPE_DISTANCE_THRESHOLD = 115;
const SWIPE_VELOCITY_THRESHOLD = 520;

/**
 * Tactile draggable flashcard stack with velocity-aware tilt and Again/Good stamp overlays.
 */
export function SwipeDeck<T extends { id: string }>({
  currentItem,
  nextItem,
  exitDirection,
  canSwipe,
  onSwipeRate,
  renderCurrent,
  renderPeek,
}: SwipeDeckProps<T>) {
  const x = useMotionValue(0);
  const rotate = useTransform(x, [-220, 0, 220], [-10, 0, 10]);
  const againOpacity = useTransform(x, [-135, -32, 0], [1, 0.2, 0]);
  const goodOpacity = useTransform(x, [0, 32, 135], [0, 0.2, 1]);

  const handleDragEnd = (
    _: MouseEvent | TouchEvent | PointerEvent,
    info: PanInfo
  ) => {
    if (!canSwipe) return;
    if (
      info.offset.x > SWIPE_DISTANCE_THRESHOLD ||
      info.velocity.x > SWIPE_VELOCITY_THRESHOLD
    ) {
      onSwipeRate(3); // Good
    } else if (
      info.offset.x < -SWIPE_DISTANCE_THRESHOLD ||
      info.velocity.x < -SWIPE_VELOCITY_THRESHOLD
    ) {
      onSwipeRate(1); // Again
    }
  };

  const exitVariant =
    exitDirection === "left"
      ? { x: -340, rotate: -14, opacity: 0 }
      : exitDirection === "right"
        ? { x: 340, rotate: 14, opacity: 0 }
        : { y: -120, scale: 0.94, opacity: 0 };

  return (
    <div className="relative mx-auto w-full max-w-2xl">
      {/* Next card peeking underneath */}
      {nextItem && (
        <motion.div
          key={`peek-${nextItem.id}`}
          initial={{ scale: 0.94, y: 16, opacity: 0.5 }}
          animate={{ scale: 0.96, y: 12, opacity: 0.72 }}
          transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 rounded-2xl border border-border bg-surface-subtle/90 overflow-hidden"
        >
          {renderPeek ? renderPeek(nextItem) : null}
        </motion.div>
      )}

      <AnimatePresence mode="popLayout" initial={false}>
        <motion.div
          key={currentItem.id}
          drag={canSwipe ? "x" : false}
          dragConstraints={{ left: 0, right: 0 }}
          dragElastic={0.65}
          onDragEnd={handleDragEnd}
          style={{ x, rotate }}
          initial={{ scale: 0.96, y: 14, opacity: 0.8 }}
          animate={{ scale: 1, y: 0, opacity: 1, x: 0, rotate: 0 }}
          exit={exitVariant}
          transition={{
            type: "spring",
            stiffness: 320,
            damping: 28,
            mass: 0.85,
          }}
          className="relative z-10 w-full touch-pan-y"
        >
          {/* Again stamp (swipe left) */}
          {canSwipe && (
            <motion.div
              style={{ opacity: againOpacity }}
              className="pointer-events-none absolute left-5 top-5 z-20 rounded-lg border-2 border-danger bg-danger-soft/95 px-3 py-1 font-mono text-xs font-bold tracking-wider text-danger uppercase -rotate-6"
            >
              Again
            </motion.div>
          )}

          {/* Good stamp (swipe right) */}
          {canSwipe && (
            <motion.div
              style={{ opacity: goodOpacity }}
              className="pointer-events-none absolute right-5 top-5 z-20 rounded-lg border-2 border-success bg-success-soft/95 px-3 py-1 font-mono text-xs font-bold tracking-wider text-success uppercase rotate-6"
            >
              Good
            </motion.div>
          )}

          {renderCurrent(currentItem)}
        </motion.div>
      </AnimatePresence>
    </div>
  );
}
