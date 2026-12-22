"use client";

import React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { motion } from "motion/react";
import { LayoutGrid, Plus, Settings, Sun, Moon } from "lucide-react";
import { cn } from "@/lib/utils/cn";
import { AralinLogo } from "@/components/brand/aralin-logo";
import { GeminiAccountButton } from "@/components/auth/gemini-account-button";
import { useTheme } from "./theme-provider";
import { QuotaBadge } from "./quota-badge";

const NAV_ITEMS = [
  { href: "/dashboard", label: "Library", mobileLabel: "Library", icon: LayoutGrid },
  { href: "/new", label: "New lesson", mobileLabel: "New", icon: Plus },
  { href: "/settings", label: "Settings", mobileLabel: "Settings", icon: Settings },
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const { resolvedTheme, toggleTheme } = useTheme();

  return (
    <div className="min-h-dvh flex flex-col bg-bg text-ink">
      {/* Compact Sticky Top Header */}
      <header className="sticky top-0 z-40 border-b border-border bg-bg/94 backdrop-blur-md pt-[env(safe-area-inset-top)]">
        <div className="mx-auto flex h-14 max-w-[1440px] items-center justify-between gap-2 px-3.5 sm:px-6">
          <div className="flex items-center gap-6 min-w-0">
            <Link
              href="/"
              className="group inline-flex items-center shrink-0 focus-visible:rounded-md"
            >
              <AralinLogo
                size="sm"
                className="sm:hidden transition-opacity duration-150 group-hover:opacity-90"
              />
              <AralinLogo className="hidden sm:inline-flex transition-opacity duration-150 group-hover:opacity-90" />
            </Link>

            <nav aria-label="Primary" className="hidden md:flex items-center gap-1">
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
                      "relative inline-flex items-center gap-2 rounded-lg px-3 py-1.5 text-sm font-medium transition-colors",
                      active
                        ? "text-ink"
                        : "text-ink-secondary hover:text-ink"
                    )}
                  >
                    {active && (
                      <motion.span
                        layoutId="aralin-nav-pill"
                        transition={{ type: "spring", stiffness: 420, damping: 34 }}
                        className="absolute inset-0 -z-10 rounded-lg border border-border bg-surface-subtle"
                      />
                    )}
                    <Icon className="h-4 w-4" />
                    <span>{item.label}</span>
                  </Link>
                );
              })}
            </nav>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <QuotaBadge className="hidden lg:inline-flex" />
            <GeminiAccountButton />
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={
                resolvedTheme === "dark"
                  ? "Switch to light mode"
                  : "Switch to dark mode"
              }
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-border bg-surface text-ink-secondary hover:bg-surface-subtle hover:text-ink transition-colors cursor-pointer shrink-0"
            >
              {resolvedTheme === "dark" ? (
                <Sun className="h-4 w-4" />
              ) : (
                <Moon className="h-4 w-4" />
              )}
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 pb-24 md:pb-8">{children}</main>

      {/* Thumb-friendly Mobile Bottom Navigation Bar */}
      <nav
        aria-label="Mobile Navigation"
        className="fixed inset-x-0 bottom-0 z-40 border-t border-border bg-bg/95 backdrop-blur-md md:hidden pb-[max(0.45rem,env(safe-area-inset-bottom))] pt-1.5 px-3"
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
                  "relative flex min-h-[46px] flex-col items-center justify-center gap-1 rounded-xl px-2 py-1 text-[11px] font-medium transition-colors",
                  active
                    ? "text-accent-ink"
                    : "text-ink-muted hover:text-ink"
                )}
              >
                {active && (
                  <motion.span
                    layoutId="aralin-mobile-tab-pill"
                    transition={{ type: "spring", stiffness: 460, damping: 36 }}
                    className="absolute inset-0 -z-10 rounded-xl bg-accent-soft/85 border border-accent-border/60"
                  />
                )}
                <Icon className="h-[18px] w-[18px]" strokeWidth={active ? 2.2 : 1.9} />
                <span>{item.mobileLabel}</span>
              </Link>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
