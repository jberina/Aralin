import React from "react";
import Link from "next/link";
import {
  ArrowRight,
  BookOpen,
  FileDown,
  HardDrive,
  Languages,
  Layers,
  Plus,
  Sparkles,
} from "lucide-react";
import { SAMPLE_LESSON_BUNDLES } from "@/data/sample-lessons";
import { LandingHeroPreview } from "@/components/landing/landing-hero-preview";
import { LandingHeaderActions } from "@/components/landing/landing-header-actions";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";

export default function LandingPage() {
  const enSample = SAMPLE_LESSON_BUNDLES[0];
  const filSample = SAMPLE_LESSON_BUNDLES[1];

  return (
    <div className="min-h-dvh bg-bg text-ink">
      {/* Minimal Editorial Navigation */}
      <header className="sticky top-0 z-40 border-b border-border bg-bg/92 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
          <Link href="/" className="inline-flex items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg border border-accent-border bg-accent-soft text-accent">
              <BookOpen className="h-4 w-4" strokeWidth={2.2} />
            </span>
            <span className="font-display text-xl font-semibold tracking-[-0.02em]">
              Aralin
            </span>
          </Link>

          <LandingHeaderActions />
        </div>
      </header>

      <main>
        {/* Asymmetric Editorial Hero */}
        <section className="mx-auto max-w-6xl px-4 pb-16 pt-12 sm:px-6 sm:pt-20 lg:pb-24">
          <div className="grid items-start gap-12 lg:grid-cols-[1.08fr_0.92fr] lg:gap-16">
            <div className="space-y-7 pt-2">
              <h1 className="font-display text-[3.1rem] leading-[1.02] tracking-[-0.03em] text-ink sm:text-[4.15rem]">
                Understand fast.
                <br />
                <span className="italic font-normal text-accent">
                  Retain longer.
                </span>
              </h1>

              <p className="max-w-[56ch] text-base leading-[1.7] text-ink-secondary sm:text-[17px]">
                Turn PDFs, lecture handouts, and study notes into citation-linked
                summaries, FSRS spaced-repetition flashcards, rubric-graded
                quizzes, and clean A4 PDF study guides. Built purely local-first
                in <strong className="font-semibold text-ink">English</strong> and{" "}
                <strong className="font-semibold text-ink">Filipino</strong> — no
                account, no paywall, ready offline.
              </p>

              <div className="flex flex-wrap items-center gap-3 pt-1">
                <Link href={`/lessons/${enSample.lesson.id}`}>
                  <Button size="lg">
                    <span>Try Sample Lesson</span>
                    <ArrowRight className="h-4 w-4" />
                  </Button>
                </Link>
                <Link href="/new">
                  <Button variant="outline" size="lg">
                    <Plus className="h-4 w-4" />
                    <span>Create From Notes</span>
                  </Button>
                </Link>
              </div>

              <div className="flex flex-wrap items-center gap-x-6 gap-y-2 border-t border-border pt-6 text-xs text-ink-muted">
                <span className="inline-flex items-center gap-1.5">
                  <HardDrive className="h-3.5 w-3.5 text-success" />
                  IndexedDB local storage
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <Languages className="h-3.5 w-3.5 text-accent" />
                  Strict EN &amp; FIL output
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <FileDown className="h-3.5 w-3.5 text-accent" />
                  Client-side A4 PDF handout
                </span>
              </div>
            </div>

            <div className="lg:pt-2">
              <LandingHeroPreview />
            </div>
          </div>
        </section>

        {/* Zero-API Sample Lessons Spread */}
        <section className="border-y border-border bg-surface-subtle/55">
          <div className="mx-auto max-w-6xl px-4 py-14 sm:px-6 sm:py-18">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
              <div className="max-w-xl">
                <h2 className="font-display text-3xl sm:text-4xl font-semibold tracking-[-0.02em] text-ink">
                  Open a complete study workspace in one click.
                </h2>
                <p className="mt-2 text-sm leading-relaxed text-ink-secondary">
                  Both sample lessons are pre-bundled with numbered source
                  passages, citations, FSRS cards, and rubric-graded quizzes —
                  zero API calls required.
                </p>
              </div>
              <Link
                href="/dashboard"
                className="inline-flex items-center gap-1.5 text-sm font-medium text-accent-ink hover:underline"
              >
                <span>Open your local library</span>
                <ArrowRight className="h-4 w-4" />
              </Link>
            </div>

            <div className="mt-8 grid gap-5 md:grid-cols-2">
              {[enSample, filSample].map((bundle) => (
                <Link
                  key={bundle.lesson.id}
                  href={`/lessons/${bundle.lesson.id}`}
                  className="group flex flex-col justify-between rounded-2xl border border-border bg-surface p-6 paper-shadow transition-all duration-150 hover:border-accent-border hover:-translate-y-0.5"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <Badge
                        variant={
                          bundle.lesson.language === "fil" ? "accent" : "default"
                        }
                      >
                        {bundle.lesson.language === "fil"
                          ? "Filipino (FIL)"
                          : "English (EN)"}
                      </Badge>
                      <span className="font-mono text-[11px] text-ink-muted tabular-nums">
                        {bundle.lesson.rawChunks.length} passages ·{" "}
                        {bundle.flashcards.length} cards ·{" "}
                        {bundle.quizQuestions.length} quiz items
                      </span>
                    </div>
                    <h3 className="mt-4 font-display text-2xl font-semibold text-ink group-hover:text-accent transition-colors">
                      {bundle.lesson.title}
                    </h3>
                    <p className="mt-2 text-sm leading-relaxed text-ink-secondary line-clamp-3">
                      {bundle.lesson.summary?.tldr}
                    </p>
                  </div>

                  <div className="mt-6 flex items-center justify-between border-t border-border pt-4 text-sm font-medium text-accent-ink">
                    <span>Explore summary, flashcards &amp; quiz</span>
                    <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
                  </div>
                </Link>
              ))}
            </div>
          </div>
        </section>

        {/* Editorial Architecture & Study Loop Breakdown (not generic 3-card row) */}
        <section className="mx-auto max-w-6xl px-4 py-16 sm:px-6 sm:py-22">
          <div className="grid gap-10 lg:grid-cols-[0.85fr_1.15fr] lg:gap-16">
            <div className="space-y-4">
              <h2 className="font-display text-3xl sm:text-4xl font-semibold tracking-[-0.02em] text-ink">
                Every claim traced back to your exact reading.
              </h2>
              <p className="text-sm leading-[1.7] text-ink-secondary">
                Generic AI flashcard wrappers fabricate details and trap your
                progress behind logins. Aralin keeps your original handout right
                beside every takeaway, schedules reviews scientifically with FSRS,
                and stores your entire library locally in your browser.
              </p>
              <div className="pt-2">
                <Link href="/new">
                  <Button variant="secondary">
                    <Sparkles className="h-4 w-4 text-accent" />
                    <span>Upload PDF, TXT, MD, or paste notes</span>
                  </Button>
                </Link>
              </div>
            </div>

            <div className="divide-y divide-border border-y border-border">
              <div className="grid gap-2 py-5 sm:grid-cols-[190px_1fr] sm:gap-6">
                <div className="flex items-center gap-2 font-medium text-sm text-ink">
                  <BookOpen className="h-4 w-4 text-accent shrink-0" />
                  <span>Citation Split-Pane</span>
                </div>
                <p className="text-sm leading-relaxed text-ink-secondary">
                  Click any <code className="rounded bg-accent-soft px-1.5 py-0.5 font-mono text-xs text-accent-ink">[s4]</code> citation inside summaries, flashcard answers, or quiz explanations to scroll straight to that source chunk with a warm highlight pulse.
                </p>
              </div>

              <div className="grid gap-2 py-5 sm:grid-cols-[190px_1fr] sm:gap-6">
                <div className="flex items-center gap-2 font-medium text-sm text-ink">
                  <Layers className="h-4 w-4 text-accent shrink-0" />
                  <span>FSRS Spaced Repetition</span>
                </div>
                <p className="text-sm leading-relaxed text-ink-secondary">
                  Powered by <code className="font-mono text-xs">ts-fsrs</code> with keyboard-first review (<kbd className="rounded border border-border bg-surface-subtle px-1.5 py-0.5 font-mono text-[11px]">Space</kbd>, <kbd className="rounded border border-border bg-surface-subtle px-1.5 py-0.5 font-mono text-[11px]">1</kbd>–<kbd className="rounded border border-border bg-surface-subtle px-1.5 py-0.5 font-mono text-[11px]">4</kbd>) and swipe gestures showing real next-review intervals.
                </p>
              </div>

              <div className="grid gap-2 py-5 sm:grid-cols-[190px_1fr] sm:gap-6">
                <div className="flex items-center gap-2 font-medium text-sm text-ink">
                  <Sparkles className="h-4 w-4 text-accent shrink-0" />
                  <span>Rubric Short Answers</span>
                </div>
                <p className="text-sm leading-relaxed text-ink-secondary">
                  Go beyond multiple choice. Write open-ended explanations and get key-point-by-key-point feedback showing exactly which rubric concepts you matched and missed.
                </p>
              </div>

              <div className="grid gap-2 py-5 sm:grid-cols-[190px_1fr] sm:gap-6">
                <div className="flex items-center gap-2 font-medium text-sm text-ink">
                  <FileDown className="h-4 w-4 text-accent shrink-0" />
                  <span>A4 PDF &amp; JSON Backup</span>
                </div>
                <p className="text-sm leading-relaxed text-ink-secondary">
                  Export any lesson summary as a formatted A4 PDF handout directly in your browser, or export and restore your entire IndexedDB library as portable JSON anytime.
                </p>
              </div>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-border bg-surface/50">
        <div className="mx-auto flex max-w-6xl flex-col gap-3 px-4 py-6 text-xs text-ink-muted sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <p>
            <span className="font-display text-sm font-semibold text-ink">
              Aralin
            </span>{" "}
            — Understand fast. Retain longer.
          </p>
          <div className="flex items-center gap-5">
            <Link href="/dashboard" className="hover:text-ink transition-colors">
              Library
            </Link>
            <Link href="/new" className="hover:text-ink transition-colors">
              New Lesson
            </Link>
            <Link href="/settings" className="hover:text-ink transition-colors">
              Settings &amp; Backup
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
