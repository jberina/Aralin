import Link from "next/link";
import { BookOpen } from "lucide-react";
import { Button } from "@/components/ui/button";

export default function NotFound() {
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center bg-bg px-4 text-center text-ink">
      <span className="flex h-12 w-12 items-center justify-center rounded-xl border border-accent-border bg-accent-soft text-accent">
        <BookOpen className="h-5 w-5" />
      </span>
      <h1 className="mt-5 font-display text-4xl font-semibold tracking-[-0.02em]">
        Page not found
      </h1>
      <p className="mt-2 max-w-md text-sm text-ink-secondary leading-relaxed">
        The study page you requested doesn&apos;t exist. Head back to your local
        library or start a new lesson.
      </p>
      <div className="mt-6 flex items-center gap-3">
        <Link href="/dashboard">
          <Button>Open Library</Button>
        </Link>
        <Link href="/">
          <Button variant="outline">Back Home</Button>
        </Link>
      </div>
    </div>
  );
}
