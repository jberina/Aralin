import React from "react";
import { ReviewSession } from "@/components/review/review-session";

export default async function LessonReviewPage({
  params,
}: {
  params: Promise<{ lessonId: string }>;
}) {
  const { lessonId } = await params;
  return <ReviewSession lessonId={decodeURIComponent(lessonId)} />;
}
