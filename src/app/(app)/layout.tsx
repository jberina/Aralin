import React from "react";
import { AppShell } from "@/components/layout/app-shell";

export default function WorkspaceGroupLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <AppShell>{children}</AppShell>;
}
