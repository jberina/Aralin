import Link from "next/link";
import { AralinLogo } from "@/components/brand/aralin-logo";
import { Button } from "@/components/ui/button";

export default function NotFound() {
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center bg-bg px-4 text-center text-ink">
      <AralinLogo showWordmark={false} size="lg" />
      <h1 className="mt-5 font-display text-4xl font-semibold tracking-[-0.02em]">
        Page not found
      </h1>
      <p className="mt-2 max-w-md text-sm text-ink-secondary leading-relaxed">
        The study page you opened does not exist. Head back to your library or
        start a new lesson.
      </p>
      <div className="mt-6 flex items-center gap-3">
        <Link href="/dashboard">
          <Button>Open library</Button>
        </Link>
        <Link href="/">
          <Button variant="outline">Back home</Button>
        </Link>
      </div>
    </div>
  );
}
