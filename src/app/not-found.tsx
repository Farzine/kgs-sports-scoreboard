import Link from "next/link";
import { Button } from "@/components/ui/button";

export const metadata = { title: "Page not found" };

export default function NotFound() {
  return (
    <main className="page grid min-h-dvh content-center justify-items-start">
      <h1 className="text-title">This page is not here</h1>
      <p className="mt-3 max-w-md text-muted-foreground">
        The match or competition may have been removed or is not public yet.
      </p>
      <Button asChild size="lg" className="mt-8">
        <Link href="/">Back to the championship</Link>
      </Button>
    </main>
  );
}
