export type LanguageCode = "en" | "fil";

export type SourceType = "paste" | "pdf" | "txt" | "md" | "sample";

export interface SourceChunk {
  id: string; // Deterministic: "s1", "s2", ...
  index: number;
  heading?: string;
  text: string;
}

export interface SummaryBullet {
  text: string;
  sourceIds: string[];
}

export interface SummarySection {
  title: string;
  bullets: SummaryBullet[];
}

export interface SummaryDefinition {
  term: string;
  definition: string;
  sourceIds: string[];
}

export interface SummaryExamTakeaway {
  point: string;
  sourceIds: string[];
}

export interface LessonSummary {
  tldr: string;
  sections: SummarySection[];
  definitions: SummaryDefinition[];
  examTakeaways: SummaryExamTakeaway[];
}

export interface Flashcard {
  id: string;
  lessonId: string;
  front: string;
  back: string;
  sourceIds: string[];
  // FSRS scheduling state (mirrors ts-fsrs Card fields)
  due: string; // ISO timestamp
  stability: number;
  difficulty: number;
  elapsedDays: number;
  scheduledDays: number;
  learningSteps?: number;
  reps: number;
  lapses: number;
  state: number; // 0=New, 1=Learning, 2=Review, 3=Relearning
  lastReview?: string;
  updatedAt: string;
}

export interface QuizQuestion {
  id: string;
  lessonId: string;
  type: "mcq" | "short_answer";
  prompt: string;
  options?: string[]; // MCQ only (4 choices)
  correctOptionIndex?: number; // MCQ only
  modelAnswer?: string; // Short answer reference
  rubricPoints?: string[]; // Key points used for grading short answers
  explanation: string;
  sourceIds: string[];
}

export interface GradeResult {
  score: number; // 0 to 100
  matchedPoints: string[];
  missedPoints: string[];
  feedback: string;
  gradedBy: "ai" | "local_rubric";
}

export interface QuizAttempt {
  id: string;
  lessonId: string;
  questionId: string;
  type: "mcq" | "short_answer";
  selectedOptionIndex?: number;
  userAnswer?: string;
  isCorrect: boolean;
  score: number; // 0-100
  gradeResult?: GradeResult;
  createdAt: string;
}

export interface ReviewLogEntry {
  id: string;
  lessonId: string;
  cardId: string;
  rating: 1 | 2 | 3 | 4; // 1=Again, 2=Hard, 3=Good, 4=Easy
  state: number;
  scheduledDays: number;
  reviewedAt: string;
}

export interface Lesson {
  id: string;
  ownerId: string | null; // null while guest/local-only
  title: string;
  language: LanguageCode;
  sourceType: SourceType;
  rawChunks: SourceChunk[];
  summary: LessonSummary | null;
  isSample?: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface UserPreferences {
  id: "preferences";
  defaultLanguage: LanguageCode;
  theme: "light" | "dark" | "system";
  updatedAt: string;
}

export interface SampleLessonBundle {
  lesson: Lesson;
  flashcards: Flashcard[];
  quizQuestions: QuizQuestion[];
}

export interface WorkspaceBackupPayload {
  version: 1;
  exportedAt: string;
  lessons: Lesson[];
  flashcards: Flashcard[];
  quizQuestions: QuizQuestion[];
  quizAttempts: QuizAttempt[];
  reviewLogs: ReviewLogEntry[];
  preferences?: UserPreferences;
}
