"use client";

import React, { useEffect, useState } from "react";
import { HardDrive, WifiOff } from "lucide-react";
import { cn } from "@/lib/utils/cn";

export function SyncIndicator({ className }: { className?: string }) {
  const [online, setOnline] = useState(true);

  useEffect(() => {
    const syncState = () => setOnline(navigator.onLine);
    syncState();
    window.addEventListener("online", syncState);
    window.addEventListener("offline", syncState);
    return () => {
      window.removeEventListener("online", syncState);
      window.removeEventListener("offline", syncState);
    };
  }, []);

  return (
    <div
      title={
        online
          ? "Saved locally in this browser (IndexedDB). Zero login required."
          : "Offline mode active — all saved lessons and FSRS reviews remain available."
      }
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border border-border bg-surface-subtle px-2.5 py-1 text-xs text-ink-secondary select-none",
        className
      )}
    >
      {online ? (
        <>
          <HardDrive className="h-3.5 w-3.5 text-success" />
          <span>Local-first</span>
        </>
      ) : (
        <>
          <WifiOff className="h-3.5 w-3.5 text-highlight" />
          <span>Offline ready</span>
        </>
      )}
    </div>
  );
}
