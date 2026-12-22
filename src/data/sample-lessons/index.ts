import cellBiologyEn from "./cell-biology.en.json";
import philippineHistoryFil from "./philippine-history.fil.json";
import type { SampleLessonBundle } from "@/lib/db/types";

export const SAMPLE_LESSON_BUNDLES: SampleLessonBundle[] = [
  cellBiologyEn as SampleLessonBundle,
  philippineHistoryFil as SampleLessonBundle,
];

export const SAMPLE_LESSON_IDS = SAMPLE_LESSON_BUNDLES.map(
  (bundle) => bundle.lesson.id
);

export function getSampleLessonBundle(
  lessonId: string
): SampleLessonBundle | undefined {
  return SAMPLE_LESSON_BUNDLES.find((bundle) => bundle.lesson.id === lessonId);
}
