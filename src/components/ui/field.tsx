import { ChevronDown } from "lucide-react";
import { useId, type ComponentProps, type ReactNode } from "react";
import { cn } from "@/lib/utils";

const box =
  "border-input bg-background text-foreground placeholder:text-muted-foreground aria-invalid:border-destructive h-11 w-full rounded-md border px-3 text-base disabled:opacity-60";

export const Input = ({ className, ...props }: ComponentProps<"input">) => (
  <input className={cn(box, className)} {...props} />
);

export const Textarea = ({
  className,
  ...props
}: ComponentProps<"textarea">) => (
  <textarea
    className={cn(box, "h-auto min-h-24 py-2.5", className)}
    {...props}
  />
);

/** The browser's own select: it works with every keyboard and phone. */
export const Select = ({
  className,
  children,
  ...props
}: ComponentProps<"select">) => (
  <span className={cn("relative block", className)}>
    <select className={cn(box, "appearance-none truncate pr-10")} {...props}>
      {children}
    </select>
    <ChevronDown
      aria-hidden
      className="pointer-events-none absolute top-1/2 right-3 size-4 -translate-y-1/2 text-muted-foreground"
    />
  </span>
);

export function Checkbox({
  label,
  hint,
  className,
  ...props
}: ComponentProps<"input"> & { label: ReactNode; hint?: ReactNode }) {
  return (
    <label
      className={cn(
        "flex min-h-11 cursor-pointer items-start gap-3 py-2",
        className,
      )}
    >
      <input
        type="checkbox"
        className="mt-0.5 size-5 shrink-0 accent-primary"
        {...props}
      />
      <span className="leading-snug">
        {label}
        {hint && (
          <span className="block text-sm text-muted-foreground">{hint}</span>
        )}
      </span>
    </label>
  );
}

/** Label, control, hint and error, tied together for screen readers. */
export function Field({
  label,
  hint,
  error,
  className,
  children,
}: {
  label: ReactNode;
  hint?: ReactNode;
  error?: string;
  className?: string;
  children: (props: {
    id: string;
    "aria-invalid"?: true;
    "aria-describedby"?: string;
  }) => ReactNode;
}) {
  const id = useId();
  const note = error ?? hint;
  return (
    <div className={cn("min-w-0", className)}>
      <label htmlFor={id} className="mb-1.5 block text-sm font-semibold">
        {label}
      </label>
      {children({
        id,
        ...(error && { "aria-invalid": true as const }),
        ...(note && { "aria-describedby": `${id}-note` }),
      })}
      {note && (
        <p
          id={`${id}-note`}
          className={cn(
            "mt-1.5 text-sm",
            error ? "text-destructive" : "text-muted-foreground",
          )}
        >
          {note}
        </p>
      )}
    </div>
  );
}
