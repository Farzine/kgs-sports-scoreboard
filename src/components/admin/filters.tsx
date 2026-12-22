"use client";

import { Search } from "lucide-react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useTransition, type CSSProperties } from "react";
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
      style={{ "--filters": selects.length } as CSSProperties}
      className={cn(
        "mb-5 grid grid-cols-2 gap-3 md:grid-cols-[repeat(var(--filters),minmax(0,1fr))]",
        search
          ? "lg:grid-cols-[minmax(14rem,1fr)_repeat(var(--filters),minmax(0,12rem))]"
          : "lg:grid-cols-[repeat(var(--filters),minmax(0,14rem))]",
        className,
      )}
    >
      {search && (
        <span className="relative col-span-full lg:col-span-1">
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
      {selects.map(({ name, label, all, options }, index) => (
        <Select
          key={name}
          aria-label={label}
          className={cn(
            // An odd one out gets the whole row of a phone.
            index === selects.length - 1 &&
              selects.length % 2 === 1 &&
              "max-md:col-span-2",
          )}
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
