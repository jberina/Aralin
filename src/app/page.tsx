import React from "react";
import Link from "next/link";
import {
  ArrowRight,
  BookOpen,
  ClipboardCheck,
  FileDown,
  HardDrive,
  Languages,
  Layers,
  Plus,
} from "lucide-react";
import { SAMPLE_LESSON_BUNDLES } from "@/data/sample-lessons";
import { AralinLogo } from "@/components/brand/aralin-logo";
import { LandingHeroPreview } from "@/components/landing/landing-hero-preview";
import { LandingHeaderActions } from "@/components/landing/landing-header-actions";
import { DotPattern } from "@/components/ui/dot-pattern";
import { BlurFade } from "@/components/ui/blur-fade";
import { MagicCard } from "@/components/ui/magic-card";
import { ShimmerButton } from "@/components/ui/shimmer-button";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";

export default function LandingPage() {
  const enSample = SAMPLE_LESSON_BUNDLES[0];
  const filSample = SAMPLE_LESSON_BUNDLES[1];

  return (
    <div className="min-h-dvh bg-bg text-ink">
      <header className="sticky top-0 z-40 border-b border-border bg-bg/92 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
          <Link href="/" className="group inline-flex items-center focus-visible:rounded-md">
            <AralinLogo className="transition-opacity duration-150 group-hover:opacity-90" />
          </Link>

          <LandingHeaderActions />
        </div>
      </header>

      <main>
        {/* Asymmetric editorial hero with subtle archival dot-grid background */}
        <section className="relative overflow-hidden">
          <DotPattern
            width={24}
            height={24}
            cr={1.15}
            className="[mask-image:radial-gradient(620px_circle_at_30%_34%,white,transparent)] opacity-80"
          />

          <div className="relative mx-auto max-w-6xl px-4 pb-14 pt-9 sm:px-6 sm:pt-18 lg:pb-24">
            <div className="grid items-start gap-10 lg:grid-cols-[1.06fr_0.94fr] lg:gap-16">
              <div className="space-y-6 sm:space-y-7 pt-1">
                <BlurFade delay={0.02} duration={0.45}>
                  <h1 className="font-display text-[2.45rem] leading-[1.04] tracking-[-0.03em] text-ink sm:text-[3.6rem] lg:text-[4.25rem]">
                    Understand fast.
                    <br />
                    <span className="italic font-normal text-accent">
                      Retain longer.
                    </span>
                  </h1>
                </BlurFade>

                <BlurFade delay={0.1} duration={0.45}>
                  <p className="max-w-[54ch] text-[15px] leading-[1.7] text-ink-secondary sm:text-[17px]">
                    Turn PDFs, lecture handouts, and class notes into cited
                    summaries, spaced-repetition flashcards, rubric-graded
                    quizzes, and printable A4 study sheets. Sign in with your
                    Gemini account to use any Gemini model in{" "}
                    <strong className="font-semibold text-ink">English</strong>{" "}
                    or{" "}
                    <strong className="font-semibold text-ink">Filipino</strong>,
                    with your library saved offline on your device.
                  </p>
                </BlurFade>

                <BlurFade delay={0.16} duration={0.45}>
                  <div className="flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-3 pt-1">
                    <Link href={`/lessons/${enSample.lesson.id}`} className="w-full sm:w-auto">
                      <ShimmerButton size="lg" className="w-full sm:w-auto">
                        <span>Try a sample lesson</span>
                        <ArrowRight className="h-4 w-4 transition-transform duration-150 group-hover:translate-x-0.5" />
                      </ShimmerButton>
                    </Link>
                    <Link href="/new" className="w-full sm:w-auto">
                      <Button variant="outline" size="lg" className="w-full sm:w-auto rounded-xl">
                        <Plus className="h-4 w-4" />
                        <span>Create from notes</span>
                      </Button>
                    </Link>
                  </div>
                </BlurFade>

                <BlurFade delay={0.22} duration={0.45}>
                  <div className="flex flex-wrap items-center gap-x-6 gap-y-2 border-t border-border pt-6 text-xs text-ink-muted">
                    <span className="inline-flex items-center gap-1.5">
                      <HardDrive className="h-3.5 w-3.5 text-success" />
                      Saved offline in your browser
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <Languages className="h-3.5 w-3.5 text-accent" />
                      English and Filipino output
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <FileDown className="h-3.5 w-3.5 text-accent" />
                      Printable A4 PDF handouts
                    </span>
                  </div>
                </BlurFade>
              </div>

              <BlurFade delay={0.14} duration={0.5} yOffset={12} className="lg:pt-1">
                <LandingHeroPreview />
              </BlurFade>
            </div>
          </div>
        </section>

        {/* Preloaded sample lessons spread */}
        <section className="border-y border-border bg-surface-subtle/55">
          <div className="mx-auto max-w-6xl px-4 py-14 sm:px-6 sm:py-18">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
              <div className="max-w-xl">
                <h2 className="font-display text-3xl sm:text-4xl font-semibold tracking-[-0.02em] text-ink">
                  Open a full lesson in one click.
                </h2>
                <p className="mt-2 text-sm leading-relaxed text-ink-secondary">
                  Both built-in sample lessons include numbered source passages,
                  citations, flashcards, and rubric-graded quizzes.
                </p>
              </div>
              <Link
                href="/dashboard"
                className="inline-flex items-center gap-1.5 text-sm font-medium text-accent-ink hover:underline"
              >
                <span>Open your library</span>
                <ArrowRight className="h-4 w-4" />
              </Link>
            </div>

            <div className="mt-8 grid gap-5 md:grid-cols-2">
              {[enSample, filSample].map((bundle) => (
                <Link
                  key={bundle.lesson.id}
                  href={`/lessons/${bundle.lesson.id}`}
                  className="block rounded-2xl focus-visible:outline-none"
                >
                  <MagicCard className="h-full p-6">
                    <div className="flex h-full flex-col justify-between">
                      <div>
                        <div className="flex items-center justify-between gap-2">
                          <Badge
                            variant={
                              bundle.lesson.language === "fil"
                                ? "accent"
                                : "default"
                            }
                          >
                            {bundle.lesson.language === "fil"
                              ? "Filipino (FIL)"
                              : "English (EN)"}
                          </Badge>
                          <span className="font-mono text-[11px] text-ink-muted tabular-nums">
                            {bundle.lesson.rawChunks.length} passages ·{" "}
                            {bundle.flashcards.length} flashcards ·{" "}
                            {bundle.quizQuestions.length} quiz items
                          </span>
                        </div>
                        <h3 className="mt-4 font-display text-2xl font-semibold text-ink transition-colors group-hover:text-accent">
                          {bundle.lesson.title}
                        </h3>
                        <p className="mt-2 text-sm leading-relaxed text-ink-secondary line-clamp-3">
                          {bundle.lesson.summary?.tldr}
                        </p>
                      </div>

                      <div className="mt-6 flex items-center justify-between border-t border-border pt-4 text-sm font-medium text-accent-ink">
                        <span>Open summary, flashcards, and quiz</span>
                        <ArrowRight className="h-4 w-4 transition-transform duration-150 group-hover:translate-x-1" />
                      </div>
                    </div>
                  </MagicCard>
                </Link>
              ))}
            </div>
          </div>
        </section>

        {/* Editorial workflow breakdown */}
        <section className="mx-auto max-w-6xl px-4 py-16 sm:px-6 sm:py-22">
          <div className="grid gap-10 lg:grid-cols-[0.85fr_1.15fr] lg:gap-16">
            <div className="space-y-4">
              <h2 className="font-display text-3xl sm:text-4xl font-semibold tracking-[-0.02em] text-ink">
                Every note links back to your reading.
              </h2>
              <p className="text-sm leading-[1.72] text-ink-secondary">
                Your original handout stays right beside the summary, flashcards,
                and quiz so you can check any detail against the exact paragraph
                it came from. Your library lives in your browser and stays
                available offline.
              </p>
              <div className="pt-2">
                <Link href="/new">
                  <Button variant="secondary" className="rounded-xl">
                    <Plus className="h-4 w-4 text-accent" />
                    <span>Upload PDF, TXT, MD, or paste notes</span>
                  </Button>
                </Link>
              </div>
            </div>

            <div className="divide-y divide-border border-y border-border">
              <div className="grid gap-2 py-5 sm:grid-cols-[190px_1fr] sm:gap-6">
                <div className="flex items-center gap-2 font-medium text-sm text-ink">
                  <BookOpen className="h-4 w-4 text-accent shrink-0" />
                  <span>Citation split-pane</span>
                </div>
                <p className="text-sm leading-relaxed text-ink-secondary">
                  Select any{" "}
                  <code className="rounded bg-accent-soft px-1.5 py-0.5 font-mono text-xs text-accent-ink">
                    [s4]
                  </code>{" "}
                  tag in a summary, flashcard, or quiz explanation to jump right
                  to that passage in the source pane.
                </p>
              </div>

              <div className="grid gap-2 py-5 sm:grid-cols-[190px_1fr] sm:gap-6">
                <div className="flex items-center gap-2 font-medium text-sm text-ink">
                  <Layers className="h-4 w-4 text-accent shrink-0" />
                  <span>Flashcards</span>
                </div>
                <p className="text-sm leading-relaxed text-ink-secondary">
                  Review with your keyboard (
                  <kbd className="rounded border border-border bg-surface-subtle px-1.5 py-0.5 font-mono text-[11px]">
                    Space
                  </kbd>{" "}
                  to flip,{" "}
                  <kbd className="rounded border border-border bg-surface-subtle px-1.5 py-0.5 font-mono text-[11px]">
                    1
                  </kbd>{" "}
                  to{" "}
                  <kbd className="rounded border border-border bg-surface-subtle px-1.5 py-0.5 font-mono text-[11px]">
                    4
                  </kbd>{" "}
                  to rate) or swipe left and right. Aralin schedules each card
                  for the next best time to review.
                </p>
              </div>

              <div className="grid gap-2 py-5 sm:grid-cols-[190px_1fr] sm:gap-6">
                <div className="flex items-center gap-2 font-medium text-sm text-ink">
                  <ClipboardCheck className="h-4 w-4 text-accent shrink-0" />
                  <span>Rubric short answers</span>
                </div>
                <p className="text-sm leading-relaxed text-ink-secondary">
                  Practice with multiple-choice questions and open-ended prompts
                  that check your explanation point by point against a clear
                  rubric.
                </p>
              </div>

              <div className="grid gap-2 py-5 sm:grid-cols-[190px_1fr] sm:gap-6">
                <div className="flex items-center gap-2 font-medium text-sm text-ink">
                  <FileDown className="h-4 w-4 text-accent shrink-0" />
                  <span>A4 PDF and JSON backup</span>
                </div>
                <p className="text-sm leading-relaxed text-ink-secondary">
                  Download any lesson summary as a formatted A4 PDF handout, or
                  export and restore your entire library as JSON from Settings.
                </p>
              </div>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-border bg-surface/50">
        <div className="mx-auto flex max-w-6xl flex-col gap-3 px-4 py-6 text-xs text-ink-muted sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <div className="flex items-center gap-3">
            <AralinLogo size="sm" />
            <span>Understand fast. Retain longer.</span>
          </div>
          <div className="flex items-center gap-5">
            <Link href="/dashboard" className="hover:text-ink transition-colors">
              Library
            </Link>
            <Link href="/new" className="hover:text-ink transition-colors">
              New lesson
            </Link>
            <Link href="/settings" className="hover:text-ink transition-colors">
              Settings and backup
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
