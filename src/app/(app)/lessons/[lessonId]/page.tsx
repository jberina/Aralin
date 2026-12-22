import React from "react";
import { StudyWorkspace } from "@/components/workspace/study-workspace";

export default async function LessonWorkspacePage({
  params,
}: {
  params: Promise<{ lessonId: string }>;
}) {
  const { lessonId } = await params;
  return <StudyWorkspace lessonId={decodeURIComponent(lessonId)} />;
}
