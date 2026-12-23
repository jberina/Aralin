"use client";

import React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { motion } from "motion/react";
import { LayoutGrid, Plus, Settings } from "lucide-react";
import { cn } from "@/lib/utils/cn";
import { AralinLogo } from "@/components/brand/aralin-logo";
import { GeminiAccountButton } from "@/components/auth/gemini-account-button";
import { QuotaBadge } from "./quota-badge";

const NAV_ITEMS = [
  { href: "/dashboard", label: "Library", mobileLabel: "Library", icon: LayoutGrid },
  { href: "/new", label: "New lesson", mobileLabel: "New", icon: Plus },
  { href: "/settings", label: "Settings", mobileLabel: "Settings", icon: Settings },
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();

  return (
    <div className="relative min-h-dvh flex flex-col bg-bg text-ink">
      {/* Shared warm archival paper grain matching the Study Room landing page */}
      <div
        aria-hidden="true"
        className="study-room-grain pointer-events-none fixed inset-0 z-[1]"
      />

      {/* Editorial Frosted Top Navigation (harmonized with Study Room landing) */}
      <header className="sticky top-0 z-40 border-b border-border bg-bg/88 backdrop-blur-md pt-[env(safe-area-inset-top)]">
        <div className="mx-auto flex h-16 max-w-[1440px] items-center justify-between gap-2 px-4 sm:px-7">
          {/* Left Wordmark — echoes landing page's Aralin / STUDY ROOM lockup */}
          <Link
            href="/"
            className="group inline-flex items-center gap-2.5 shrink-0 focus-visible:rounded-full"
          >
            <AralinLogo
              showWordmark={false}
              size="sm"
              className="transition-transform duration-200 group-hover:scale-[1.03]"
            />
            <span className="flex flex-col leading-none">
              <span className="font-editorial text-[17px] font-semibold tracking-[-0.03em] text-ink">
                Aralin
              </span>
              <span className="mt-0.5 text-[9px] font-semibold uppercase tracking-[0.2em] text-ink-muted">
                STUDY ROOM
              </span>
            </span>
          </Link>

          {/* Centered Frosted Pill Navigation */}
          <nav
            aria-label="Primary"
            className="hidden md:flex items-center gap-1 rounded-full border border-border bg-white/75 p-1 shadow-[0_8px_24px_-16px_rgba(20,20,20,0.22)] backdrop-blur-md"
          >
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const active =
                pathname === item.href ||
                (item.href === "/dashboard" && pathname.startsWith("/lessons"));
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={cn(
                    "relative inline-flex items-center gap-1.5 rounded-full px-4 py-1.5 text-[13px] font-medium transition-colors",
                    active ? "text-[#f4f1ea]" : "text-ink-secondary hover:text-ink"
                  )}
                >
                  {active && (
                    <motion.span
                      layoutId="aralin-nav-pill"
                      transition={{ type: "spring", stiffness: 420, damping: 34 }}
                      className="absolute inset-0 -z-10 rounded-full bg-[#141414]"
                    />
                  )}
                  <Icon className="h-3.5 w-3.5" />
                  <span>{item.label}</span>
                </Link>
              );
            })}
          </nav>

          {/* Right Controls (Quota + AI Provider Hub — light theme only) */}
          <div className="flex items-center gap-2 shrink-0">
            <QuotaBadge className="hidden lg:inline-flex" />
            <GeminiAccountButton />
          </div>
        </div>
      </header>

      <main className="relative z-10 flex-1 pb-24 md:pb-12">{children}</main>

      {/* Thumb-friendly Frosted Mobile Bottom Navigation Pill Bar */}
      <nav
        aria-label="Mobile Navigation"
        className="fixed inset-x-0 bottom-0 z-40 border-t border-border bg-bg/92 backdrop-blur-md md:hidden pb-[max(0.45rem,env(safe-area-inset-bottom))] pt-1.5 px-3"
      >
        <div className="mx-auto grid max-w-md grid-cols-3 gap-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active =
              pathname === item.href ||
              (item.href === "/dashboard" && pathname.startsWith("/lessons"));
            return (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  "relative flex min-h-[46px] flex-col items-center justify-center gap-1 rounded-full px-2 py-1 text-[11px] font-medium transition-colors",
                  active ? "text-[#f4f1ea]" : "text-ink-muted hover:text-ink"
                )}
              >
                {active && (
                  <motion.span
                    layoutId="aralin-mobile-tab-pill"
                    transition={{ type: "spring", stiffness: 460, damping: 36 }}
                    className="absolute inset-0 -z-10 rounded-full bg-[#141414]"
                  />
                )}
                <Icon className="h-[17px] w-[17px]" strokeWidth={active ? 2.2 : 1.9} />
                <span>{item.mobileLabel}</span>
              </Link>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
