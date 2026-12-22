import { SAMPLE_LESSON_BUNDLES } from "@/data/sample-lessons";
import { getAralinDb } from "./indexeddb";
import type {
  Flashcard,
  LanguageCode,
  Lesson,
  QuizAttempt,
  QuizQuestion,
  ReviewLogEntry,
  UserPreferences,
  WorkspaceBackupPayload,
} from "./types";
import {
  scheduleFlashcardReview,
  type StudyRating,
} from "@/lib/fsrs/scheduler";

const SEED_MARKER_KEY = "aralin-samples-seeded-v1";

/**
 * Ensures preloaded zero-API-cost sample lessons exist in IndexedDB on first visit.
 * Users who explicitly delete a sample lesson won't have it force-recreated unless
 * they restore sample lessons or reset local data.
 */
export async function ensureSampleLessonsSeeded(force = false): Promise<void> {
  if (typeof window === "undefined") return;
  const db = getAralinDb();

  const alreadySeeded = window.localStorage.getItem(SEED_MARKER_KEY) === "true";
  const existingCount = await db.lessons.count();

  if (!force && alreadySeeded && existingCount > 0) {
    return;
  }

  await db.transaction(
    "rw",
    [db.lessons, db.flashcards, db.quizQuestions],
    async () => {
      for (const bundle of SAMPLE_LESSON_BUNDLES) {
        const exists = await db.lessons.get(bundle.lesson.id);
        if (!exists || force) {
          await db.lessons.put(bundle.lesson);
          await db.flashcards.bulkPut(bundle.flashcards);
          await db.quizQuestions.bulkPut(bundle.quizQuestions);
        }
      }
    }
  );

  window.localStorage.setItem(SEED_MARKER_KEY, "true");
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
  const db = getAralinDb();
  const [lesson, flashcards, quizQuestions, quizAttempts] = await Promise.all([
    db.lessons.get(lessonId),
    db.flashcards.where("lessonId").equals(lessonId).toArray(),
    db.quizQuestions.where("lessonId").equals(lessonId).toArray(),
    db.quizAttempts.where("lessonId").equals(lessonId).toArray(),
  ]);

  return { lesson, flashcards, quizQuestions, quizAttempts };
}

export async function listLessonsWithStats(): Promise<
  Array<{
    lesson: Lesson;
    flashcards: Flashcard[];
    questionCount: number;
    attemptCount: number;
  }>
> {
  await ensureSampleLessonsSeeded();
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

  await db.transaction("rw", [db.flashcards, db.reviewLogs, db.lessons], async () => {
    await db.flashcards.put(updatedCard);
    await db.reviewLogs.put(log);
    await db.lessons.update(card.lessonId, { updatedAt: now.toISOString() });
  });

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
  if (existing) return existing;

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
  patch: Partial<Pick<UserPreferences, "defaultLanguage" | "theme">>
): Promise<UserPreferences> {
  const db = getAralinDb();
  const current = await getUserPreferences();
  const next: UserPreferences = {
    ...current,
    ...patch,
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

export async function exportWorkspaceBackup(): Promise<WorkspaceBackupPayload> {
  const db = getAralinDb();
  const [
    lessons,
    flashcards,
    quizQuestions,
    quizAttempts,
    reviewLogs,
    preferences,
  ] = await Promise.all([
    db.lessons.toArray(),
    db.flashcards.toArray(),
    db.quizQuestions.toArray(),
    db.quizAttempts.toArray(),
    db.reviewLogs.toArray(),
    db.preferences.get("preferences"),
  ]);

  return {
    version: 1,
    exportedAt: new Date().toISOString(),
    lessons,
    flashcards,
    quizQuestions,
    quizAttempts,
    reviewLogs,
    preferences,
  };
}

export async function importWorkspaceBackup(
  payload: WorkspaceBackupPayload,
  mode: "merge" | "replace" = "merge"
): Promise<{ lessonCount: number; cardCount: number }> {
  if (!payload || payload.version !== 1 || !Array.isArray(payload.lessons)) {
    throw new Error("Invalid Aralin backup file format.");
  }

  const db = getAralinDb();
  await db.transaction(
    "rw",
    [
      db.lessons,
      db.flashcards,
      db.quizQuestions,
      db.quizAttempts,
      db.reviewLogs,
      db.preferences,
    ],
    async () => {
      if (mode === "replace") {
        await Promise.all([
          db.lessons.clear(),
          db.flashcards.clear(),
          db.quizQuestions.clear(),
          db.quizAttempts.clear(),
          db.reviewLogs.clear(),
        ]);
      }

      if (payload.lessons.length > 0) await db.lessons.bulkPut(payload.lessons);
      if (payload.flashcards?.length > 0)
        await db.flashcards.bulkPut(payload.flashcards);
      if (payload.quizQuestions?.length > 0)
        await db.quizQuestions.bulkPut(payload.quizQuestions);
      if (payload.quizAttempts?.length > 0)
        await db.quizAttempts.bulkPut(payload.quizAttempts);
      if (payload.reviewLogs?.length > 0)
        await db.reviewLogs.bulkPut(payload.reviewLogs);
      if (payload.preferences) await db.preferences.put(payload.preferences);
    }
  );

  return {
    lessonCount: payload.lessons.length,
    cardCount: payload.flashcards?.length ?? 0,
  };
}

export async function clearAllLocalData(reseedSamples = true): Promise<void> {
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

  if (typeof window !== "undefined") {
    window.localStorage.removeItem(SEED_MARKER_KEY);
  }

  if (reseedSamples) {
    await ensureSampleLessonsSeeded(true);
  }
}
