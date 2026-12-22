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
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div className="min-w-0">
        <h1 className="text-3xl">{title}</h1>
        {children && (
          <p className="mt-1.5 max-w-2xl text-muted-foreground">{children}</p>
        )}
      </div>
      {actions && <div className="flex flex-wrap gap-3">{actions}</div>}
    </div>
  );
}
