import { getAralinDb } from "./indexeddb";
import type {
  Flashcard,
  LanguageCode,
  Lesson,
  QuizAttempt,
  QuizQuestion,
  ReviewLogEntry,
  UserPreferences,
} from "./types";
import {
  scheduleFlashcardReview,
  type StudyRating,
} from "@/lib/fsrs/scheduler";

const LEGACY_SAMPLE_IDS = [
  "sample-cell-biology-en",
  "sample-philippine-history-fil",
];
const CLEANUP_MARKER_KEY = "aralin-samples-removed-v2";

/**
 * One-time cleanup removing legacy preloaded sample lessons from existing browsers.
 */
export async function purgeLegacySampleLessons(): Promise<void> {
  if (typeof window === "undefined") return;
  if (window.localStorage.getItem(CLEANUP_MARKER_KEY) === "true") return;

  const db = getAralinDb();
  await db.transaction(
    "rw",
    [db.lessons, db.flashcards, db.quizQuestions, db.quizAttempts, db.reviewLogs],
    async () => {
      for (const sampleId of LEGACY_SAMPLE_IDS) {
        const found = await db.lessons.get(sampleId);
        if (found) {
          await db.lessons.delete(sampleId);
          await db.flashcards.where("lessonId").equals(sampleId).delete();
          await db.quizQuestions.where("lessonId").equals(sampleId).delete();
          await db.quizAttempts.where("lessonId").equals(sampleId).delete();
          await db.reviewLogs.where("lessonId").equals(sampleId).delete();
        }
      }
    }
  );
  window.localStorage.setItem(CLEANUP_MARKER_KEY, "true");
}

export async function saveFullLessonBundle(params: {
  lesson: Lesson;
  flashcards: Flashcard[];
  quizQuestions: QuizQuestion[];
}): Promise<void> {
  const db = getAralinDb();
  await db.transaction(
    "rw",
    [db.lessons, db.flashcards, db.quizQuestions],
    async () => {
      await db.lessons.put(params.lesson);
      if (params.flashcards.length > 0) {
        await db.flashcards.bulkPut(params.flashcards);
      }
      if (params.quizQuestions.length > 0) {
        await db.quizQuestions.bulkPut(params.quizQuestions);
      }
    }
  );
}

export async function getLessonBundle(lessonId: string): Promise<{
  lesson: Lesson | undefined;
  flashcards: Flashcard[];
  quizQuestions: QuizQuestion[];
  quizAttempts: QuizAttempt[];
}> {
  await purgeLegacySampleLessons();
  const db = getAralinDb();
  const [lesson, flashcards, quizQuestions, quizAttempts] = await Promise.all([
    db.lessons.get(lessonId),
    db.flashcards.where("lessonId").equals(lessonId).toArray(),
    db.quizQuestions.where("lessonId").equals(lessonId).toArray(),
    db.quizAttempts.where("lessonId").equals(lessonId).toArray(),
  ]);

  return { lesson, flashcards, quizQuestions, quizAttempts };
}

export async function listAllLessons(): Promise<Lesson[]> {
  await purgeLegacySampleLessons();
  const db = getAralinDb();
  return db.lessons.orderBy("updatedAt").reverse().toArray();
}

export async function listLessonsWithStats(): Promise<
  Array<{
    lesson: Lesson;
    flashcards: Flashcard[];
    questionCount: number;
    attemptCount: number;
  }>
> {
  await purgeLegacySampleLessons();
  const db = getAralinDb();
  const [lessons, allCards, allQuestions, allAttempts] = await Promise.all([
    db.lessons.orderBy("updatedAt").reverse().toArray(),
    db.flashcards.toArray(),
    db.quizQuestions.toArray(),
    db.quizAttempts.toArray(),
  ]);

  const cardsByLesson = new Map<string, Flashcard[]>();
  for (const card of allCards) {
    const arr = cardsByLesson.get(card.lessonId) ?? [];
    arr.push(card);
    cardsByLesson.set(card.lessonId, arr);
  }

  const questionsCount = new Map<string, number>();
  for (const q of allQuestions) {
    questionsCount.set(q.lessonId, (questionsCount.get(q.lessonId) ?? 0) + 1);
  }

  const attemptsCount = new Map<string, number>();
  for (const a of allAttempts) {
    attemptsCount.set(a.lessonId, (attemptsCount.get(a.lessonId) ?? 0) + 1);
  }

  return lessons.map((lesson) => ({
    lesson,
    flashcards: cardsByLesson.get(lesson.id) ?? [],
    questionCount: questionsCount.get(lesson.id) ?? 0,
    attemptCount: attemptsCount.get(lesson.id) ?? 0,
  }));
}

export async function recordFlashcardReview(
  card: Flashcard,
  rating: StudyRating
): Promise<{ updatedCard: Flashcard; log: ReviewLogEntry }> {
  const db = getAralinDb();
  const now = new Date();
  const { updatedCard, scheduledDays, state } = scheduleFlashcardReview(
    card,
    rating,
    now
  );

  const log: ReviewLogEntry = {
    id: crypto.randomUUID(),
    lessonId: card.lessonId,
    cardId: card.id,
    rating,
    state,
    scheduledDays,
    reviewedAt: now.toISOString(),
  };

  await db.transaction(
    "rw",
    [db.flashcards, db.reviewLogs, db.lessons],
    async () => {
      await db.flashcards.put(updatedCard);
      await db.reviewLogs.put(log);
      await db.lessons.update(card.lessonId, { updatedAt: now.toISOString() });
    }
  );

  return { updatedCard, log };
}

export async function saveQuizAttempt(attempt: QuizAttempt): Promise<void> {
  const db = getAralinDb();
  await db.transaction("rw", [db.quizAttempts, db.lessons], async () => {
    await db.quizAttempts.put(attempt);
    await db.lessons.update(attempt.lessonId, {
      updatedAt: new Date().toISOString(),
    });
  });
}

export async function deleteLesson(lessonId: string): Promise<void> {
  const db = getAralinDb();
  await db.transaction(
    "rw",
    [db.lessons, db.flashcards, db.quizQuestions, db.quizAttempts, db.reviewLogs],
    async () => {
      await db.lessons.delete(lessonId);
      await db.flashcards.where("lessonId").equals(lessonId).delete();
      await db.quizQuestions.where("lessonId").equals(lessonId).delete();
      await db.quizAttempts.where("lessonId").equals(lessonId).delete();
      await db.reviewLogs.where("lessonId").equals(lessonId).delete();
    }
  );
}

export async function getUserPreferences(): Promise<UserPreferences> {
  const db = getAralinDb();
  const existing = await db.preferences.get("preferences");
  if (existing) {
    return {
      ...existing,
      theme: "light",
    };
  }

  const fallback: UserPreferences = {
    id: "preferences",
    defaultLanguage: "en",
    theme: "light",
    updatedAt: new Date().toISOString(),
  };
  await db.preferences.put(fallback);
  return fallback;
}

export async function updateUserPreferences(
  patch: Partial<Pick<UserPreferences, "defaultLanguage">>
): Promise<UserPreferences> {
  const db = getAralinDb();
  const current = await getUserPreferences();
  const next: UserPreferences = {
    ...current,
    ...patch,
    theme: "light",
    updatedAt: new Date().toISOString(),
  };
  await db.preferences.put(next);
  return next;
}

export async function getDefaultLanguage(): Promise<LanguageCode> {
  try {
    const prefs = await getUserPreferences();
    return prefs.defaultLanguage;
  } catch {
    return "en";
  }
}

export async function clearAllLocalData(): Promise<void> {
  const db = getAralinDb();
  await db.transaction(
    "rw",
    [
      db.lessons,
      db.flashcards,
      db.quizQuestions,
      db.quizAttempts,
      db.reviewLogs,
    ],
    async () => {
      await Promise.all([
        db.lessons.clear(),
        db.flashcards.clear(),
        db.quizQuestions.clear(),
        db.quizAttempts.clear(),
        db.reviewLogs.clear(),
      ]);
    }
  );
}
