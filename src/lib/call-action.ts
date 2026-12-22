import type { ActionResult } from "@/server/action";

export const OFFLINE =
  "No connection to the server, so this is not saved yet. Check the network and try again.";

/** Calls a Server Action. A dropped connection becomes a normal failure. */
export async function callAction<T>(
  call: () => Promise<ActionResult<T>>,
): Promise<ActionResult<T>> {
  try {
    return await call();
  } catch (error) {
    // Next.js navigates by throwing. Let it.
    if (String((error as { digest?: string }).digest).startsWith("NEXT_"))
      throw error;
    return { ok: false, code: "invalid", message: OFFLINE, details: [] };
  }
}
