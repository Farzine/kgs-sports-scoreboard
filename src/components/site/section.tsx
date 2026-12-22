import { ChevronRight } from "lucide-react";
import type { ReactNode } from "react";
import { QuickLink } from "@/components/ui/quick-link";
import { cn } from "@/lib/utils";

export function Section({
  title,
  aside,
  link,
  id,
  className,
  children,
}: {
  title: string;
  /** Stands beside the title, for example the live sign. */
  aside?: ReactNode;
  link?: { href: string; label: string };
  id?: string;
  className?: string;
  children: ReactNode;
}) {
  return (
    <section id={id} className={cn("page mt-14 lg:mt-20", className)}>
      <div className="mb-5 flex flex-wrap items-center justify-between gap-x-6 gap-y-2">
        <div className="flex items-center gap-3.5">
          <span
            aria-hidden
            className="h-7 w-2 -skew-x-[10deg] rounded-[2px] bg-primary"
          />
          <h2 className="sporty text-heading">{title}</h2>
          {aside}
        </div>
        {link && (
          <QuickLink
            href={link.href}
            className="group flex min-h-11 items-center gap-1 text-sm font-semibold text-primary underline-offset-4 hover:underline"
          >
            {link.label}
            <ChevronRight
              aria-hidden
              className="size-4 transition-transform group-hover:translate-x-1"
            />
          </QuickLink>
        )}
      </div>
      <div className="reveal">{children}</div>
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
