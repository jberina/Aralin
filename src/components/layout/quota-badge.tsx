"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Sparkles } from "lucide-react";
import { cn } from "@/lib/utils/cn";

export interface QuotaResponse {
  used: number;
  limit: number;
  remaining: number;
  resetAt: string;
  aiConfigured?: boolean;
}

export function QuotaBadge({ className }: { className?: string }) {
  const [quota, setQuota] = useState<QuotaResponse | null>(null);

  const loadQuota = useCallback(async () => {
    try {
      const res = await fetch("/api/quota", { cache: "no-store" });
      if (!res.ok) return;
      const data = (await res.json()) as QuotaResponse;
      setQuota(data);
    } catch {
      // Offline or unreachable — leave quiet
    }
  }, []);

  useEffect(() => {
    void loadQuota();
    const handleRefresh = () => void loadQuota();
    window.addEventListener("aralin:quota-updated", handleRefresh);
    return () => {
      window.removeEventListener("aralin:quota-updated", handleRefresh);
    };
  }, [loadQuota]);

  if (!quota) {
    return (
      <div
        className={cn(
          "inline-flex h-7 w-24 animate-pulse rounded-full bg-surface-subtle",
          className
        )}
      />
    );
  }

  const depleted = quota.remaining === 0;

  return (
    <Link
      href="/new"
      title={`Daily guest AI generations remaining. Resets at ${new Date(quota.resetAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}.`}
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium transition-colors tabular-nums",
        depleted
          ? "border-danger-border bg-danger-soft text-danger"
          : "border-accent-border bg-accent-soft text-accent-ink hover:bg-accent-soft/80",
        className
      )}
    >
      <Sparkles className="h-3.5 w-3.5" />
      <span>
        {quota.remaining}/{quota.limit} today
      </span>
    </Link>
  );
}
