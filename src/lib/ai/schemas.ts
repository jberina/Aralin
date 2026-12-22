import { z } from "zod";

export const languageCodeSchema = z.enum(["en", "fil"]);

export const sourceChunkSchema = z.object({
  id: z.string().min(1),
  index: z.number().int().nonnegative(),
  heading: z.string().optional(),
  text: z.string().min(1),
});

export const lessonSummarySchema = z.object({
  tldr: z
    .string()
    .min(20)
    .describe("Concise 2-3 sentence overview synthesizing the full source."),
  sections: z
    .array(
      z.object({
        title: z.string().min(2),
        bullets: z
          .array(
            z.object({
              text: z.string().min(8),
              sourceIds: z
                .array(z.string().min(1))
                .min(1)
                .describe("Valid chunk IDs like s1, s2 supporting this bullet."),
            })
          )
          .min(1)
          .max(6),
      })
    )
    .min(2)
    .max(6),
  definitions: z
    .array(
      z.object({
        term: z.string().min(1),
        definition: z.string().min(8),
        sourceIds: z.array(z.string().min(1)).min(1),
      })
    )
    .min(2)
    .max(10),
  examTakeaways: z
    .array(
      z.object({
        point: z.string().min(10),
        sourceIds: z.array(z.string().min(1)).min(1),
      })
    )
    .min(2)
    .max(6),
});

export const flashcardsResponseSchema = z.object({
  cards: z
    .array(
      z.object({
        front: z
          .string()
          .min(8)
          .describe("Focused active-recall prompt testing one discrete concept."),
        back: z
          .string()
          .min(4)
          .describe("Crisp, accurate answer grounded strictly in the source."),
        sourceIds: z.array(z.string().min(1)).min(1),
      })
    )
    .min(8)
    .max(20),
});

export const quizResponseSchema = z.object({
  mcq: z
    .array(
      z.object({
        prompt: z.string().min(10),
        options: z.array(z.string().min(1)).length(4),
        correctOptionIndex: z.number().int().min(0).max(3),
        explanation: z.string().min(10),
        sourceIds: z.array(z.string().min(1)).min(1),
      })
    )
    .min(3)
    .max(6),
  shortAnswer: z
    .array(
      z.object({
        prompt: z.string().min(10),
        modelAnswer: z.string().min(20),
        rubricPoints: z
          .array(z.string().min(6))
          .min(2)
          .max(4)
          .describe("2-4 concise, checkable key points expected in a full-credit answer."),
        explanation: z.string().min(10),
        sourceIds: z.array(z.string().min(1)).min(1),
      })
    )
    .min(2)
    .max(4),
});

export const gradeResponseSchema = z.object({
  score: z
    .number()
    .int()
    .min(0)
    .max(100)
    .describe("Percentage score from 0 to 100 based on rubric coverage."),
  matchedPoints: z
    .array(z.string())
    .describe("Exact rubric points the student adequately covered."),
  missedPoints: z
    .array(z.string())
    .describe("Exact rubric points the student missed or stated inaccurately."),
  feedback: z
    .string()
    .min(10)
    .describe("Actionable, encouraging 2-3 sentence feedback referencing the rubric."),
});

export type LessonSummarySchema = z.infer<typeof lessonSummarySchema>;
export type FlashcardsResponseSchema = z.infer<typeof flashcardsResponseSchema>;
export type QuizResponseSchema = z.infer<typeof quizResponseSchema>;
export type GradeResponseSchema = z.infer<typeof gradeResponseSchema>;
