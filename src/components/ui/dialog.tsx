"use client";

import { X } from "lucide-react";
import { Dialog as Radix } from "radix-ui";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";
import { buttonVariants } from "./button";

export function Dialog({
  open,
  onOpenChange,
  title,
  description,
  wide = false,
  trigger,
  children,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: ReactNode;
  wide?: boolean;
  trigger?: ReactNode;
  children: ReactNode;
}) {
  return (
    <Radix.Root open={open} onOpenChange={onOpenChange}>
      {trigger && <Radix.Trigger asChild>{trigger}</Radix.Trigger>}
      <Radix.Portal>
        <Radix.Overlay className="fixed inset-0 z-50 bg-black/70 duration-150 data-[state=open]:animate-in data-[state=open]:fade-in" />
        <Radix.Content
          {...(!description && { "aria-describedby": undefined })}
          className={cn(
            "fixed inset-x-0 bottom-0 z-50 max-h-[92dvh] overflow-y-auto rounded-t-lg border border-input bg-popover p-5 duration-150 data-[state=open]:animate-in data-[state=open]:fade-in data-[state=open]:slide-in-from-bottom-4 sm:inset-0 sm:m-auto sm:h-fit sm:w-[calc(100%-2rem)] sm:rounded-lg sm:p-6",
            wide ? "sm:max-w-2xl" : "sm:max-w-md",
          )}
        >
          <div className="mb-4 flex items-start justify-between gap-4">
            <Radix.Title className="pt-1.5 text-xl font-bold">
              {title}
            </Radix.Title>
            <Radix.Close
              aria-label="Close"
              className={cn(
                buttonVariants({ variant: "ghost", size: "icon" }),
                "-mt-1 -mr-2",
              )}
            >
              <X />
            </Radix.Close>
          </div>
          {description && (
            <Radix.Description asChild>
              <div className="mb-5 space-y-2 text-muted-foreground">
                {description}
              </div>
            </Radix.Description>
          )}
          {children}
        </Radix.Content>
      </Radix.Portal>
    </Radix.Root>
  );
}
