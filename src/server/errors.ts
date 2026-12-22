export type ErrorCode =
  "invalid" | "forbidden" | "missing" | "conflict" | "confirm" | "limited";

/** An error whose message is meant for the person using the site. */
export class AppError extends Error {
  constructor(
    readonly code: ErrorCode,
    message: string,
    /** Extra lines, such as the matches a change would clear. */
    readonly details: string[] = [],
  ) {
    super(message);
    this.name = "AppError";
  }
}
