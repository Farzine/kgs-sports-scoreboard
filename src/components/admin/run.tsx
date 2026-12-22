"use client";

import {
  createContext,
  useCallback,
  useContext,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { Toaster, toast } from "sonner";
import type { ActionResult } from "@/server/action";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Field, Input } from "@/components/ui/field";
import { callAction } from "@/lib/call-action";

export interface Ask {
  title: string;
  body?: string;
  details?: string[];
  action: string;
  danger?: boolean;
  /** Text the person has to type, for changes that cannot be undone. */
  typed?: string;
}
type Prompt = (ask: Ask) => Promise<boolean>;

const PromptContext = createContext<Prompt | null>(null);

/** Holds the one confirmation dialog and the messages of the admin area. */
export function RunProvider({ children }: { children: ReactNode }) {
  const [ask, setAsk] = useState<Ask | null>(null);
  const [open, setOpen] = useState(false);
  const [typed, setTyped] = useState("");
  const settle = useRef<(answer: boolean) => void>(undefined);

  const prompt = useCallback<Prompt>((next) => {
    setAsk(next);
    setTyped("");
    setOpen(true);
    return new Promise((resolve) => (settle.current = resolve));
  }, []);
  const answer = (value: boolean) => {
    setOpen(false);
    settle.current?.(value);
  };

  return (
    <PromptContext value={prompt}>
      {children}
      <Dialog
        open={open}
        onOpenChange={(next) => !next && answer(false)}
        title={ask?.title ?? ""}
        description={
          ask?.body || ask?.details?.length ? (
            <>
              {ask.body && <p>{ask.body}</p>}
              {ask.details && ask.details.length > 0 && (
                <ul className="list-disc space-y-1 pl-5 text-foreground">
                  {ask.details.map((line) => (
                    <li key={line}>{line}</li>
                  ))}
                </ul>
              )}
            </>
          ) : undefined
        }
      >
        <form
          onSubmit={(event) => {
            event.preventDefault();
            answer(true);
          }}
        >
          {ask?.typed && (
            <Field label={`Type “${ask.typed}” to confirm`} className="mb-5">
              {(props) => (
                <Input
                  {...props}
                  value={typed}
                  onChange={(event) => setTyped(event.target.value)}
                  autoComplete="off"
                />
              )}
            </Field>
          )}
          <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
            <Button variant="secondary" onClick={() => answer(false)}>
              Cancel
            </Button>
            <Button
              type="submit"
              variant={ask?.danger ? "danger" : "primary"}
              disabled={Boolean(ask?.typed) && typed.trim() !== ask?.typed}
            >
              {ask?.action}
            </Button>
          </div>
        </form>
      </Dialog>
      <Toaster
        theme="dark"
        position="top-center"
        toastOptions={{
          style: {
            background: "var(--popover)",
            border: "1px solid var(--input)",
            color: "var(--foreground)",
            fontFamily: "var(--font-sans)",
            fontSize: "0.9375rem",
          },
        }}
      />
    </PromptContext>
  );
}

/**
 * Runs a Server Action from a button or form: asks first when needed, shows
 * the outcome, and asks again when the change would clear later scores.
 */
export function useRun() {
  const prompt = useContext(PromptContext)!;
  const [pending, setPending] = useState(false);

  async function run<T>(
    call: (confirmed: boolean) => Promise<ActionResult<T>>,
    { ask, success }: { ask?: Ask; success?: string } = {},
  ): Promise<ActionResult<T> | null> {
    if (ask && !(await prompt(ask))) return null;
    setPending(true);
    try {
      let result = await callAction(() => call(false));
      if (!result.ok && result.code === "confirm") {
        setPending(false);
        const yes = await prompt({
          title: "Clear later scores?",
          body: result.message,
          details: result.details,
          action: "Save and clear them",
          danger: true,
        });
        if (!yes) return null;
        setPending(true);
        result = await callAction(() => call(true));
      }
      if (!result.ok)
        toast.error(result.message, {
          description: result.details.join(" ") || undefined,
          duration: 9000,
        });
      else if (success) toast.success(success);
      return result;
    } finally {
      setPending(false);
    }
  }
  return { run, pending };
}
