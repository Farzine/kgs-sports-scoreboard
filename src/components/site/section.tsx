import Link from "next/link";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

export function Section({
  title,
  link,
  id,
  className,
  children,
}: {
  title: string;
  link?: { href: string; label: string };
  id?: string;
  className?: string;
  children: ReactNode;
}) {
  return (
    <section id={id} className={cn("page mt-16 lg:mt-24", className)}>
      <div className="mb-5 flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
        <h2 className="text-heading">{title}</h2>
        {link && (
          <Link
            href={link.href}
            className="text-sm font-semibold text-primary underline-offset-4 hover:underline"
          >
            {link.label}
          </Link>
        )}
      </div>
      {children}
    </section>
  );
}

/** Says what will appear here and, when useful, what to do meanwhile. */
export function Empty({ children }: { children: ReactNode }) {
  return (
    <p className="rounded-lg border border-dashed border-border px-5 py-8 text-center text-balance text-muted-foreground">
      {children}
    </p>
  );
}
