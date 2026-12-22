"use client";

import React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  BookOpen,
  LayoutGrid,
  Plus,
  Settings,
  Sun,
  Moon,
} from "lucide-react";
import { cn } from "@/lib/utils/cn";
import { useTheme } from "./theme-provider";
import { SyncIndicator } from "./sync-indicator";
import { QuotaBadge } from "./quota-badge";

const NAV_ITEMS = [
  { href: "/dashboard", label: "Library", icon: LayoutGrid },
  { href: "/new", label: "New Lesson", icon: Plus },
  { href: "/settings", label: "Settings", icon: Settings },
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const { resolvedTheme, toggleTheme } = useTheme();

  return (
    <div className="min-h-dvh flex flex-col bg-bg text-ink">
      <header className="sticky top-0 z-40 border-b border-border bg-bg/92 backdrop-blur-md">
        <div className="mx-auto flex h-14 max-w-[1440px] items-center justify-between gap-4 px-4 sm:px-6">
          <div className="flex items-center gap-6">
            <Link
              href="/"
              className="group inline-flex items-center gap-2.5 focus-visible:rounded-md"
            >
              <span className="flex h-8 w-8 items-center justify-center rounded-lg border border-accent-border bg-accent-soft text-accent transition-transform duration-150 group-hover:scale-[1.03]">
                <BookOpen className="h-4 w-4" strokeWidth={2.2} />
              </span>
              <span className="font-display text-xl font-semibold tracking-[-0.02em] text-ink">
                Aralin
              </span>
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
                      "inline-flex items-center gap-2 rounded-lg px-3 py-1.5 text-sm font-medium transition-colors",
                      active
                        ? "bg-surface-subtle text-ink"
                        : "text-ink-secondary hover:bg-surface-subtle/60 hover:text-ink"
                    )}
                  >
                    <Icon className="h-4 w-4" />
                    <span>{item.label}</span>
                  </Link>
                );
              })}
            </nav>
          </div>

          <div className="flex items-center gap-2 sm:gap-2.5">
            <SyncIndicator className="hidden sm:inline-flex" />
            <QuotaBadge />
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={
                resolvedTheme === "dark"
                  ? "Switch to warm light paper mode"
                  : "Switch to warm charcoal dark mode"
              }
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-border bg-surface text-ink-secondary hover:bg-surface-subtle hover:text-ink transition-colors cursor-pointer"
            >
              {resolvedTheme === "dark" ? (
                <Sun className="h-4 w-4" />
              ) : (
                <Moon className="h-4 w-4" />
              )}
            </button>
          </div>
        </div>

        {/* Mobile bottom-of-header compact nav */}
        <nav
          aria-label="Mobile Navigation"
          className="flex md:hidden items-center justify-around border-t border-border bg-bg px-2 py-1.5"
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
                  "inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors",
                  active
                    ? "bg-accent-soft text-accent-ink"
                    : "text-ink-secondary hover:text-ink"
                )}
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>
      </header>

      <main className="flex-1">{children}</main>
    </div>
  );
}
