"use client";

import { Button } from "@/components/ui/button";

export default function ErrorPage({ reset }: { reset: () => void }) {
  return (
    <main className="page grid min-h-dvh content-center justify-items-start">
      <h1 className="text-title">Scores cannot be loaded</h1>
      <p className="mt-3 max-w-md text-muted-foreground">
        The connection to the scoreboard failed. Saved results are safe. Wait a
        moment, then try again.
      </p>
      <Button size="lg" className="mt-8" onClick={reset}>
        Try again
      </Button>
    </main>
  );
}
