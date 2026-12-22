"use client";

import { Search } from "lucide-react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useTransition } from "react";
import { Input, Select } from "@/components/ui/field";
import { cn } from "@/lib/utils";

export interface FilterSelect {
  name: string;
  label: string;
  /** Shown first; stands for "no filter". */
  all?: string;
  options: { value: string; label: string }[];
}

/** Search box and selects that live in the address, so a view can be shared. */
export function Filters({
  search,
  selects,
  clear = [],
  className,
}: {
  search?: string;
  selects: FilterSelect[];
  /** Other parameters that stop making sense when a filter changes. */
  clear?: string[];
  className?: string;
}) {
  const router = useRouter();
  const path = usePathname();
  const params = useSearchParams();
  const [pending, start] = useTransition();
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);

  const set = (name: string, value: string) => {
    const next = new URLSearchParams(params);
    if (value) next.set(name, value);
    else next.delete(name);
    clear.forEach((key) => next.delete(key));
    start(() => router.replace(`${path}?${next}`, { scroll: false }));
  };

  return (
    <div
      role="search"
      aria-busy={pending}
      className={cn("mb-5 flex flex-wrap gap-3", className)}
    >
      {search && (
        <span className="relative min-w-52 flex-1">
          <Search
            aria-hidden
            className="absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
          />
          <Input
            type="search"
            aria-label={search}
            placeholder={search}
            defaultValue={params.get("q") ?? ""}
            className="pl-9"
            onChange={(event) => {
              const { value } = event.target;
              clearTimeout(timer.current);
              timer.current = setTimeout(() => set("q", value.trim()), 250);
            }}
          />
        </span>
      )}
      {selects.map(({ name, label, all, options }) => (
        <Select
          key={name}
          aria-label={label}
          className="min-w-40 flex-1 sm:flex-none"
          value={params.get(name) ?? ""}
          onChange={(event) => set(name, event.target.value)}
        >
          {all && <option value="">{all}</option>}
          {options.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </Select>
      ))}
    </div>
  );
}
