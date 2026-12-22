import {
  createEmptyCard,
  fsrs,
  generatorParameters,
  Rating,
  State,
  type Card,
  type Grade,
} from "ts-fsrs";
import type { Flashcard } from "@/lib/db/types";

export type StudyRating = 1 | 2 | 3 | 4;

export interface IntervalPreview {
  rating: StudyRating;
  label: string;
  keyHint: string;
  intervalText: string;
  nextDue: string;
}

const schedulerParams = generatorParameters({
  request_retention: 0.9,
  maximum_interval: 365,
  enable_fuzz: true,
  enable_short_term: true,
});

const fsrsEngine = fsrs(schedulerParams);

function toFsrsGrade(rating: StudyRating): Grade {
  switch (rating) {
    case 1:
      return Rating.Again;
    case 2:
      return Rating.Hard;
    case 3:
      return Rating.Good;
    case 4:
      return Rating.Easy;
  }
}

export function flashcardToFsrsCard(card: Flashcard): Card {
  return {
    due: new Date(card.due),
    stability: card.stability,
    difficulty: card.difficulty,
    elapsed_days: card.elapsedDays,
    scheduled_days: card.scheduledDays,
    learning_steps: card.learningSteps ?? 0,
    reps: card.reps,
    lapses: card.lapses,
    state: card.state as State,
    last_review: card.lastReview ? new Date(card.lastReview) : undefined,
  };
}

export function createNewFlashcard(params: {
  id: string;
  lessonId: string;
  front: string;
  back: string;
  sourceIds: string[];
  now?: Date;
}): Flashcard {
  const now = params.now ?? new Date();
  const empty = createEmptyCard(now);
  return {
    id: params.id,
    lessonId: params.lessonId,
    front: params.front,
    back: params.back,
    sourceIds: params.sourceIds,
    due: empty.due.toISOString(),
    stability: empty.stability,
    difficulty: empty.difficulty,
    elapsedDays: empty.elapsed_days,
    scheduledDays: empty.scheduled_days,
    learningSteps: empty.learning_steps,
    reps: empty.reps,
    lapses: empty.lapses,
    state: empty.state,
    updatedAt: now.toISOString(),
  };
}

export function scheduleFlashcardReview(
  card: Flashcard,
  rating: StudyRating,
  now: Date = new Date()
): {
  updatedCard: Flashcard;
  scheduledDays: number;
  state: number;
} {
  const fsrsCard = flashcardToFsrsCard(card);
  const recordLog = fsrsEngine.repeat(fsrsCard, now);
  const grade = toFsrsGrade(rating);
  const next = recordLog[grade];

  const updatedCard: Flashcard = {
    ...card,
    due: next.card.due.toISOString(),
    stability: next.card.stability,
    difficulty: next.card.difficulty,
    elapsedDays: next.card.elapsed_days,
    scheduledDays: next.card.scheduled_days,
    learningSteps: next.card.learning_steps,
    reps: next.card.reps,
    lapses: next.card.lapses,
    state: next.card.state,
    lastReview: now.toISOString(),
    updatedAt: now.toISOString(),
  };

  return {
    updatedCard,
    scheduledDays: next.card.scheduled_days,
    state: next.card.state,
  };
}

export function formatIntervalDuration(from: Date, to: Date): string {
  const diffMs = Math.max(0, to.getTime() - from.getTime());
  const diffMin = Math.round(diffMs / 60_000);

  if (diffMin < 1) return "<1m";
  if (diffMin < 60) return `${diffMin}m`;

  const diffHours = Math.round(diffMin / 60);
  if (diffHours < 24) return `${diffHours}h`;

  const diffDays = Math.round(diffMs / 86_400_000);
  if (diffDays < 30) return `${diffDays}d`;

  const diffMonths = Math.round(diffDays / 30);
  if (diffMonths < 12) return `${diffMonths}mo`;

  const diffYears = (diffDays / 365).toFixed(1).replace(/\.0$/, "");
  return `${diffYears}y`;
}

export function previewReviewIntervals(
  card: Flashcard,
  now: Date = new Date()
): IntervalPreview[] {
  const fsrsCard = flashcardToFsrsCard(card);
  const outcomes = fsrsEngine.repeat(fsrsCard, now);

  const items: Array<{ rating: StudyRating; label: string; keyHint: string }> = [
    { rating: 1, label: "Again", keyHint: "1" },
    { rating: 2, label: "Hard", keyHint: "2" },
    { rating: 3, label: "Good", keyHint: "3" },
    { rating: 4, label: "Easy", keyHint: "4" },
  ];

  return items.map((item) => {
    const nextCard = outcomes[toFsrsGrade(item.rating)].card;
    return {
      ...item,
      intervalText: formatIntervalDuration(now, nextCard.due),
      nextDue: nextCard.due.toISOString(),
    };
  });
}

export function isCardDue(card: Flashcard, now: Date = new Date()): boolean {
  return new Date(card.due).getTime() <= now.getTime();
}

export function computeMasteryPercent(cards: Flashcard[]): number {
  if (cards.length === 0) return 0;
  let scoreSum = 0;
  for (const card of cards) {
    if (card.state === State.Review && card.stability >= 7) {
      scoreSum += 1;
    } else if (card.state === State.Review) {
      scoreSum += 0.78;
    } else if (card.state === State.Learning || card.state === State.Relearning) {
      scoreSum += 0.4;
    } else if (card.reps > 0) {
      scoreSum += 0.25;
    }
  }
  return Math.round((scoreSum / cards.length) * 100);
}

export function getCardStateLabel(state: number): string {
  switch (state) {
    case State.New:
      return "New";
    case State.Learning:
      return "Learning";
    case State.Review:
      return "Review";
    case State.Relearning:
      return "Relearning";
    default:
      return "New";
  }
}
