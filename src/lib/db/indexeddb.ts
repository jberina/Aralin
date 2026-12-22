import Dexie, { type EntityTable } from "dexie";
import type {
  Flashcard,
  Lesson,
  QuizAttempt,
  QuizQuestion,
  ReviewLogEntry,
  UserPreferences,
} from "./types";

class AralinDatabase extends Dexie {
  lessons!: EntityTable<Lesson, "id">;
  flashcards!: EntityTable<Flashcard, "id">;
  quizQuestions!: EntityTable<QuizQuestion, "id">;
  quizAttempts!: EntityTable<QuizAttempt, "id">;
  reviewLogs!: EntityTable<ReviewLogEntry, "id">;
  preferences!: EntityTable<UserPreferences, "id">;

  constructor() {
    super("aralin-local-v1");

    this.version(1).stores({
      lessons: "id, language, sourceType, isSample, updatedAt, createdAt",
      flashcards: "id, lessonId, due, state, updatedAt",
      quizQuestions: "id, lessonId, type",
      quizAttempts: "id, lessonId, questionId, createdAt",
      reviewLogs: "id, lessonId, cardId, reviewedAt",
      preferences: "id",
    });
  }
}

let dbInstance: AralinDatabase | null = null;

export function getAralinDb(): AralinDatabase {
  if (typeof window === "undefined") {
    throw new Error("IndexedDB is only available in the browser.");
  }
  if (!dbInstance) {
    dbInstance = new AralinDatabase();
  }
  return dbInstance;
}
