import "server-only";
import { refresh } from "next/cache";
import { unstable_rethrow } from "next/navigation";
import { z } from "zod";
import type { CurrentUser } from "./auth";
import { AppError, type ErrorCode } from "./errors";
import { assertUser } from "./session";

export type ActionResult<T = unknown> =
  | { ok: true; data: T }
  | { ok: false; code: ErrorCode; message: string; details: string[] };

export function toFailure(error: unknown): ActionResult<never> {
  if (error instanceof AppError)
    return {
      ok: false,
      code: error.code,
      message: error.message,
      details: error.details,
    };
  if (error instanceof z.ZodError)
    return {
      ok: false,
      code: "invalid",
      message: error.issues[0]?.message ?? "Check what you entered.",
      details: [],
    };
  console.error(error);
  return {
    ok: false,
    code: "invalid",
    message: "This could not be saved. Try again in a moment.",
    details: [],
  };
}

/**
 * Runs a change for a signed-in person: checks the session, validates the
 * input, refreshes the page, and turns errors into messages that are safe to
 * show. The service it calls decides whether this person may do it.
 */
export async function action<S extends z.ZodType, T>(
  schema: S,
  input: unknown,
  work: (user: CurrentUser, input: z.output<S>) => Promise<T>,
): Promise<ActionResult<T>> {
  try {
    const user = await assertUser();
    const data = await work(user, schema.parse(input));
    refresh();
    return { ok: true, data };
  } catch (error) {
    unstable_rethrow(error);
    // A conflict means the page is out of date, so show the latest state.
    if (error instanceof AppError && error.code === "conflict") refresh();
    return toFailure(error);
  }
}
