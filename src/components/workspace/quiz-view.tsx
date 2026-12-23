"use client";

import React, { useMemo, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import {
  CheckCircle2,
  CheckSquare,
  XCircle,
  Loader2,
  ClipboardCheck,
  History,
  RotateCcw,
} from "lucide-react";
import type {
  GradeResult,
  LanguageCode,
  QuizAttempt,
  QuizQuestion,
  SourceChunk,
} from "@/lib/db/types";
import { saveQuizAttempt } from "@/lib/db/repository";
import { getAiRequestHeaders } from "@/lib/ai/client-key";
import { gradeLocalShortAnswer } from "@/lib/ai/local-ai";
import { useAiAccount } from "@/components/auth/gemini-account-provider";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { CitationPill } from "./citation-pill";
import { useToast } from "@/components/ui/toast";

interface QuizViewProps {
  lessonId: string;
  language: LanguageCode;
  chunks: SourceChunk[];
  questions: QuizQuestion[];
  attempts: QuizAttempt[];
  activeSourceId: string | null;
  onJumpToSource: (sourceId: string) => void;
  onAttemptSaved: (attempt: QuizAttempt) => void;
}

export function QuizView({
  lessonId,
  language,
  chunks,
  questions,
  attempts,
  activeSourceId,
  onJumpToSource,
  onAttemptSaved,
}: QuizViewProps) {
  const { toast } = useToast();
  const { activeProvider, localConfig } = useAiAccount();
  const [selectedMcq, setSelectedMcq] = useState<Record<string, number>>({});
  const [shortAnswers, setShortAnswers] = useState<Record<string, string>>({});
  const [gradingId, setGradingId] = useState<string | null>(null);
  const [gradeResults, setGradeResults] = useState<Record<string, GradeResult>>(
    {}
  );
  const [showHistory, setShowHistory] = useState(false);

  const mcqQuestions = useMemo(
    () => questions.filter((q) => q.type === "mcq"),
    [questions]
  );
  const shortAnswerQuestions = useMemo(
    () => questions.filter((q) => q.type === "short_answer"),
    [questions]
  );

  const stats = useMemo(() => {
    let answered = 0;
    let totalScore = 0;
    for (const q of mcqQuestions) {
      if (selectedMcq[q.id] !== undefined) {
        answered += 1;
        totalScore += selectedMcq[q.id] === q.correctOptionIndex ? 100 : 0;
      }
    }
    for (const q of shortAnswerQuestions) {
      if (gradeResults[q.id]) {
        answered += 1;
        totalScore += gradeResults[q.id].score;
      }
    }
    return {
      answered,
      total: questions.length,
      avgScore: answered > 0 ? Math.round(totalScore / answered) : null,
    };
  }, [
    mcqQuestions,
    shortAnswerQuestions,
    selectedMcq,
    gradeResults,
    questions.length,
  ]);

  const handleSelectMcq = async (question: QuizQuestion, optionIndex: number) => {
    if (selectedMcq[question.id] !== undefined) return;
    setSelectedMcq((prev) => ({ ...prev, [question.id]: optionIndex }));

    const isCorrect = optionIndex === question.correctOptionIndex;
    const attempt: QuizAttempt = {
      id: crypto.randomUUID(),
      lessonId,
      questionId: question.id,
      type: "mcq",
      selectedOptionIndex: optionIndex,
      isCorrect,
      score: isCorrect ? 100 : 0,
      createdAt: new Date().toISOString(),
    };

    try {
      await saveQuizAttempt(attempt);
      onAttemptSaved(attempt);
    } catch {
      // Non-blocking storage error
    }
  };

  const handleGradeShortAnswer = async (question: QuizQuestion) => {
    const answerText = (shortAnswers[question.id] ?? "").trim();
    if (answerText.length < 6) {
      toast({
        title:
          language === "fil"
            ? "Masyadong maikli ang sagot"
            : "Write a bit more first",
        description:
          language === "fil"
            ? "Maglagay ng kahit isang kumpletong pangungusap bago ipa-grade."
            : "Write at least a short sentence so your answer can be checked against the rubric.",
        tone: "error",
      });
      return;
    }

    setGradingId(question.id);
    try {
      const supportingChunks = chunks.filter((c) =>
        question.sourceIds.includes(c.id)
      );

      let result: GradeResult;
      if (activeProvider === "local") {
        result = await gradeLocalShortAnswer({
          questionPrompt: question.prompt,
          modelAnswer: question.modelAnswer ?? "",
          rubricPoints: question.rubricPoints ?? [],
          studentAnswer: answerText,
          language,
          supportingChunks,
          config: localConfig,
        });
      } else {
        const res = await fetch("/api/grade", {
          method: "POST",
          headers: getAiRequestHeaders({ "Content-Type": "application/json" }),
          body: JSON.stringify({
            questionPrompt: question.prompt,
            modelAnswer: question.modelAnswer ?? "",
            rubricPoints: question.rubricPoints ?? [],
            studentAnswer: answerText,
            language,
            supportingChunks,
          }),
        });

        const data = await res.json();
        if (!res.ok) {
          throw new Error(data.error || "Unable to grade response right now.");
        }
        result = data as GradeResult;
      }

      setGradeResults((prev) => ({ ...prev, [question.id]: result }));

      const attempt: QuizAttempt = {
        id: crypto.randomUUID(),
        lessonId,
        questionId: question.id,
        type: "short_answer",
        userAnswer: answerText,
        isCorrect: result.score >= 70,
        score: result.score,
        gradeResult: result,
        createdAt: new Date().toISOString(),
      };
      await saveQuizAttempt(attempt);
      onAttemptSaved(attempt);
    } catch (err) {
      toast({
        title: "Grading failed",
        description:
          err instanceof Error ? err.message : "Please try submitting again.",
        tone: "error",
      });
    } finally {
      setGradingId(null);
    }
  };

  const handleResetQuiz = () => {
    setSelectedMcq({});
    setShortAnswers({});
    setGradeResults({});
  };

  if (questions.length === 0) {
    return (
      <div className="rounded-2xl border border-dashed border-border bg-surface p-10 text-center">
        <ClipboardCheck className="mx-auto h-7 w-7 text-ink-muted" />
        <p className="mt-3 font-display text-lg text-ink">No quiz items yet</p>
        <p className="mt-1 text-sm text-ink-secondary">
          Create a lesson to generate multiple-choice and rubric-graded short
          answers.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-8 pb-8 max-w-[74ch] min-w-0 break-words">
      {/* Quiz status bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border bg-surface p-4 sm:px-5 paper-shadow">
        <div>
          <h2 className="font-display text-xl font-semibold text-ink">
            {language === "fil" ? "Pagsasanay at Quiz" : "Practice quiz"}
          </h2>
          <p className="text-xs text-ink-secondary tabular-nums mt-0.5">
            {stats.answered}/{stats.total} answered this session
            {stats.avgScore !== null ? ` · ${stats.avgScore}% average` : ""}
            {attempts.length > 0 ? ` · ${attempts.length} saved attempts` : ""}
          </p>
        </div>
        <div className="flex items-center gap-2">
          {attempts.length > 0 && (
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setShowHistory((s) => !s)}
            >
              <History className="h-3.5 w-3.5" />
              <span>
                {showHistory ? "Hide history" : `History (${attempts.length})`}
              </span>
            </Button>
          )}
          {stats.answered > 0 && (
            <Button variant="ghost" size="sm" onClick={handleResetQuiz}>
              <RotateCcw className="h-3.5 w-3.5" />
              <span>Reset</span>
            </Button>
          )}
        </div>
      </div>

      {/* Collapsible Attempt History */}
      <AnimatePresence initial={false}>
        {showHistory && attempts.length > 0 && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
            className="overflow-hidden"
          >
            <div className="rounded-2xl border border-border bg-surface-subtle/60 p-4 space-y-2.5">
              <h3 className="text-xs font-semibold uppercase tracking-wide text-ink-secondary">
                Recent attempts
              </h3>
              <div className="max-h-56 space-y-2 overflow-y-auto pr-1">
                {[...attempts]
                  .sort(
                    (a, b) =>
                      new Date(b.createdAt).getTime() -
                      new Date(a.createdAt).getTime()
                  )
                  .slice(0, 12)
                  .map((att) => {
                    const q = questions.find((item) => item.id === att.questionId);
                    return (
                      <div
                        key={att.id}
                        className="flex items-center justify-between gap-3 rounded-xl border border-border bg-surface px-3.5 py-2.5 text-xs"
                      >
                        <div className="min-w-0 flex-1">
                          <p className="truncate font-medium text-ink">
                            {q?.prompt ?? "Quiz question"}
                          </p>
                          <p className="text-ink-muted">
                            {att.type === "mcq"
                              ? "Multiple choice"
                              : "Short answer"}{" "}
                            ·{" "}
                            {new Date(att.createdAt).toLocaleString([], {
                              month: "short",
                              day: "numeric",
                              hour: "2-digit",
                              minute: "2-digit",
                            })}
                          </p>
                        </div>
                        <Badge variant={att.score >= 70 ? "success" : "danger"}>
                          <span className="tabular-nums">{att.score}%</span>
                        </Badge>
                      </div>
                    );
                  })}
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Multiple-Choice Questions */}
      {mcqQuestions.length > 0 && (
        <section className="space-y-4">
          <h3 className="font-display text-xl font-semibold text-ink">
            {language === "fil"
              ? "Maramihang pagpipilian"
              : "Multiple choice"}
          </h3>

          <div className="space-y-4">
            {mcqQuestions.map((q, qIdx) => {
              const chosen = selectedMcq[q.id];
              const answered = chosen !== undefined;
              const isCorrect = answered && chosen === q.correctOptionIndex;

              return (
                <div
                  key={q.id}
                  className="rounded-2xl border border-border bg-surface p-5 sm:p-6 paper-shadow"
                >
                  <div className="flex items-start justify-between gap-3">
                    <p className="font-medium text-[15px] leading-relaxed text-ink">
                      <span className="mr-2 font-mono text-xs text-accent-ink">
                        Q{qIdx + 1}.
                      </span>
                      {q.prompt}
                    </p>
                    {answered && (
                      <Badge variant={isCorrect ? "success" : "danger"}>
                        {isCorrect ? "Correct" : "Review"}
                      </Badge>
                    )}
                  </div>

                  <div className="mt-4 space-y-2">
                    {(q.options ?? []).map((opt, optIdx) => {
                      const isThisChoice = chosen === optIdx;
                      const isRightOption = optIdx === q.correctOptionIndex;

                      let optionClasses =
                        "border-border bg-bg/50 text-ink hover:bg-surface-subtle hover:border-border-strong";
                      if (answered) {
                        if (isRightOption) {
                          optionClasses =
                            "border-success-border bg-success-soft text-ink";
                        } else if (isThisChoice) {
                          optionClasses =
                            "border-danger-border bg-danger-soft text-ink";
                        } else {
                          optionClasses =
                            "border-border bg-bg/30 text-ink-muted opacity-75";
                        }
                      }

                      return (
                        <button
                          key={optIdx}
                          type="button"
                          disabled={answered}
                          onClick={() => void handleSelectMcq(q, optIdx)}
                          className={`flex w-full items-start gap-3 rounded-xl border px-3.5 py-3 text-left text-sm transition-colors ${optionClasses} ${
                            answered ? "cursor-default" : "cursor-pointer"
                          }`}
                        >
                          <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-md border border-current/25 font-mono text-[11px] font-semibold">
                            {String.fromCharCode(65 + optIdx)}
                          </span>
                          <span className="min-w-0 flex-1 leading-relaxed break-words">{opt}</span>
                          {answered && isRightOption && (
                            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-success" />
                          )}
                          {answered && isThisChoice && !isRightOption && (
                            <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-danger" />
                          )}
                        </button>
                      );
                    })}
                  </div>

                  <AnimatePresence initial={false}>
                    {answered && (
                      <motion.div
                        initial={{ height: 0, opacity: 0 }}
                        animate={{ height: "auto", opacity: 1 }}
                        exit={{ height: 0, opacity: 0 }}
                        transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
                        className="overflow-hidden"
                      >
                        <div className="mt-4 rounded-xl border border-border bg-surface-subtle/75 p-4 text-sm leading-relaxed text-ink-secondary">
                          <span className="font-semibold text-ink">
                            {language === "fil" ? "Paliwanag: " : "Explanation: "}
                          </span>
                          {q.explanation}
                          {q.sourceIds.length > 0 && (
                            <span className="ml-1.5 inline-flex flex-wrap gap-1 align-baseline">
                              {q.sourceIds.map((sid) => (
                                <CitationPill
                                  key={sid}
                                  sourceId={sid}
                                  active={activeSourceId === sid}
                                  onSelect={onJumpToSource}
                                />
                              ))}
                            </span>
                          )}
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Short-Answer Rubric Questions */}
      {shortAnswerQuestions.length > 0 && (
        <section className="space-y-4">
          <div>
            <h3 className="font-display text-xl font-semibold text-ink">
              {language === "fil"
                ? "Maikling sagot na may rubric"
                : "Short answer with rubric grading"}
            </h3>
            <p className="mt-1 text-xs text-ink-secondary">
              Write in your own words. Aralin checks your explanation against
              each point in the rubric.
            </p>
          </div>

          <div className="space-y-5">
            {shortAnswerQuestions.map((q, idx) => {
              const result = gradeResults[q.id];
              const isGrading = gradingId === q.id;
              const value = shortAnswers[q.id] ?? "";

              return (
                <div
                  key={q.id}
                  className="rounded-2xl border border-border bg-surface p-5 sm:p-6 paper-shadow"
                >
                  <div className="flex items-start justify-between gap-3">
                    <p className="font-medium text-[15px] leading-relaxed text-ink">
                      <span className="mr-2 font-mono text-xs text-accent-ink">
                        SA{idx + 1}.
                      </span>
                      {q.prompt}
                    </p>
                    {result && (
                      <Badge
                        variant={
                          result.score >= 75
                            ? "success"
                            : result.score >= 45
                              ? "highlight"
                              : "danger"
                        }
                      >
                        <span className="tabular-nums">{result.score}%</span>
                      </Badge>
                    )}
                  </div>

                  <textarea
                    rows={4}
                    value={value}
                    onChange={(e) =>
                      setShortAnswers((prev) => ({
                        ...prev,
                        [q.id]: e.target.value,
                      }))
                    }
                    placeholder={
                      language === "fil"
                        ? "Isulat ang iyong paliwanag gamit ang sariling salita..."
                        : "Write your explanation in your own words..."
                    }
                    className="mt-3.5 w-full resize-y rounded-xl border border-border bg-bg/60 p-3.5 text-base sm:text-sm leading-relaxed text-ink placeholder:text-ink-muted focus:border-accent focus:bg-surface focus:outline-none"
                  />

                  <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
                    <span className="text-xs text-ink-muted tabular-nums">
                      {q.rubricPoints?.length ?? 0} rubric checkpoints
                    </span>
                    <Button
                      size="sm"
                      disabled={isGrading || value.trim().length === 0}
                      onClick={() => void handleGradeShortAnswer(q)}
                    >
                      {isGrading ? (
                        <>
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          <span>Grading...</span>
                        </>
                      ) : (
                        <>
                          <CheckSquare className="h-3.5 w-3.5" />
                          <span>
                            {result ? "Re-grade answer" : "Check against rubric"}
                          </span>
                        </>
                      )}
                    </Button>
                  </div>

                  <AnimatePresence initial={false}>
                    {result && (
                      <motion.div
                        initial={{ height: 0, opacity: 0 }}
                        animate={{ height: "auto", opacity: 1 }}
                        exit={{ height: 0, opacity: 0 }}
                        transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
                        className="overflow-hidden"
                      >
                        <div className="mt-4 space-y-4 rounded-xl border border-border bg-surface-subtle/75 p-4">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <p className="text-sm font-medium text-ink">
                              {result.feedback}
                            </p>
                            <span className="font-mono text-[11px] text-ink-muted">
                              {result.gradedBy === "ai"
                                ? "AI rubric grader"
                                : "Local rubric grader"}
                            </span>
                          </div>

                          <div className="grid gap-3 sm:grid-cols-2">
                            <div className="rounded-lg border border-success-border/70 bg-success-soft/55 p-3">
                              <p className="text-xs font-semibold text-success">
                                Matched points ({result.matchedPoints.length})
                              </p>
                              {result.matchedPoints.length === 0 ? (
                                <p className="mt-1.5 text-xs text-ink-secondary">
                                  None matched yet. Review the missed points and
                                  try again.
                                </p>
                              ) : (
                                <ul className="mt-1.5 space-y-1.5">
                                  {result.matchedPoints.map((pt, i) => (
                                    <li
                                      key={i}
                                      className="flex items-start gap-1.5 text-xs leading-relaxed text-ink"
                                    >
                                      <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-success" />
                                      <span>{pt}</span>
                                    </li>
                                  ))}
                                </ul>
                              )}
                            </div>

                            <div className="rounded-lg border border-danger-border/70 bg-danger-soft/45 p-3">
                              <p className="text-xs font-semibold text-danger">
                                Missed points ({result.missedPoints.length})
                              </p>
                              {result.missedPoints.length === 0 ? (
                                <p className="mt-1.5 text-xs text-ink-secondary">
                                  All rubric points covered.
                                </p>
                              ) : (
                                <ul className="mt-1.5 space-y-1.5">
                                  {result.missedPoints.map((pt, i) => (
                                    <li
                                      key={i}
                                      className="flex items-start gap-1.5 text-xs leading-relaxed text-ink"
                                    >
                                      <XCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-danger" />
                                      <span>{pt}</span>
                                    </li>
                                  ))}
                                </ul>
                              )}
                            </div>
                          </div>

                          {q.modelAnswer && (
                            <div className="rounded-lg border border-border bg-surface p-3 text-xs leading-relaxed text-ink-secondary">
                              <span className="font-semibold text-ink">
                                {language === "fil"
                                  ? "Halimbawang sagot: "
                                  : "Reference answer: "}
                              </span>
                              {q.modelAnswer}
                              {q.sourceIds.length > 0 && (
                                <span className="ml-1.5 inline-flex flex-wrap gap-1 align-baseline">
                                  {q.sourceIds.map((sid) => (
                                    <CitationPill
                                      key={sid}
                                      sourceId={sid}
                                      active={activeSourceId === sid}
                                      onSelect={onJumpToSource}
                                    />
                                  ))}
                                </span>
                              )}
                            </div>
                          )}
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
}
