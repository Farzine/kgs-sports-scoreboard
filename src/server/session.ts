import "server-only";
import { cache } from "react";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { SESSION_HOURS, userForToken } from "./auth";
import { AppError } from "./errors";
import { listEvents, type EventRow } from "./events";

export const SESSION_COOKIE = "kite_session";
export const EVENT_COOKIE = "kite_event";

export const getUser = cache(async () =>
  userForToken((await cookies()).get(SESSION_COOKIE)?.value),
);

/** For pages. Signed-out visitors go to the sign-in page. */
export async function requireUser() {
  return (await getUser()) ?? redirect("/admin/login");
}

/** For actions and route handlers. */
export async function assertUser() {
  const user = await getUser();
  if (!user)
    throw new AppError("forbidden", "You were signed out. Sign in again.");
  return user;
}

export async function setSession(token: string, expiresAt: Date) {
  (await cookies()).set(SESSION_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    expires: expiresAt,
    maxAge: SESSION_HOURS * 3600,
  });
}

/** The visitor's address as reported by the hosting platform. */
export async function clientAddress() {
  const list = await headers();
  return (
    list.get("x-real-ip") ??
    list.get("x-forwarded-for")?.split(",")[0]?.trim() ??
    "unknown"
  );
}

/** The event being worked on in the admin area, and the ones to choose from. */
export const getWorkspace = cache(async () => {
  const user = await requireUser();
  const events = await listEvents(user);
  const chosen = (await cookies()).get(EVENT_COOKIE)?.value;
  const event: EventRow | undefined =
    events.find((item) => item.id === chosen) ??
    events.find((item) => item.featured) ??
    events[0];
  return { user, events, event };
});

/** Like getWorkspace, for pages that make no sense without an event. */
export async function requireWorkspace() {
  const { user, events, event } = await getWorkspace();
  if (!event) redirect("/admin/events");
  return { user, events, event };
}
