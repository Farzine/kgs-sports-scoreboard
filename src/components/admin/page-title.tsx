import type { ReactNode } from "react";

export function PageTitle({
  title,
  children,
  actions,
}: {
  title: string;
  /** One line that says what this page is for or what state it is in. */
  children?: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-x-6 gap-y-4">
      <div className="min-w-0">
        <h1 className="sporty text-3xl leading-none break-words">{title}</h1>
        {children && (
          <p className="mt-2 max-w-2xl text-muted-foreground">{children}</p>
        )}
      </div>
      {actions && (
        // Side by side on a phone, and as wide as it is.
        <div className="flex flex-wrap gap-3 max-sm:w-full max-sm:*:flex-1">
          {actions}
        </div>
      )}
    </div>
  );
}
