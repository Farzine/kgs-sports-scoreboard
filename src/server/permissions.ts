import type { CurrentUser } from "./auth";
import { AppError } from "./errors";

/**
 * view    see the admin area of an event
 * score   enter and finalise scores
 * manage  set up an event, correct or reset results
 * system  create events, manage accounts
 */
export type Permission = "view" | "score" | "manage" | "system";

export interface Scope {
  eventId?: string;
  competitionId?: string;
}

export function can(
  user: CurrentUser,
  permission: Permission,
  scope: Scope = {},
): boolean {
  if (user.role === "super_admin") return true;
  if (permission === "system") return false;
  if (!scope.eventId || !user.eventIds.includes(scope.eventId)) return false;
  if (permission === "view") return true;
  if (user.role === "event_admin") return true;
  return (
    user.role === "scorekeeper" &&
    permission === "score" &&
    (user.competitionIds.length === 0 ||
      (scope.competitionId !== undefined &&
        user.competitionIds.includes(scope.competitionId)))
  );
}

export function authorize(
  user: CurrentUser,
  permission: Permission,
  scope: Scope = {},
) {
  if (!can(user, permission, scope))
    throw new AppError("forbidden", "Your account is not allowed to do this.");
}
