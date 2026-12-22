const parts = (timeZone: string) =>
  new Intl.DateTimeFormat("en-GB", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  });

/** The wall clock in `timeZone` at `date`, as "2026-12-30T14:05". */
export function toLocalInput(date: Date | string | null, timeZone: string) {
  if (!date) return "";
  const p = Object.fromEntries(
    parts(timeZone)
      .formatToParts(new Date(date))
      .map((part) => [part.type, part.value]),
  );
  return `${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}`;
}

/** Reads "2026-12-30T14:05" as a wall clock time in `timeZone`. */
export function fromLocalInput(value: string, timeZone: string): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value)) return null;
  const wanted = Date.parse(`${value}:00Z`);
  if (Number.isNaN(wanted)) return null;
  let guess = wanted;
  // Two passes are enough, also next to a clock change.
  for (let i = 0; i < 2; i++) {
    const shown = Date.parse(`${toLocalInput(new Date(guess), timeZone)}:00Z`);
    guess += wanted - shown;
  }
  return new Date(guess);
}

/** A time as people say it: 12 hours, with AM in the morning. */
export interface Clock {
  /** 1 to 12. */
  hour: number;
  /** Two digits. */
  minute: string;
  half: "AM" | "PM";
}

/** Reads "14:05". */
export function splitClock(value: string): Clock {
  const [hour = "0", minute = "00"] = value.split(":");
  return {
    hour: Number(hour) % 12 || 12,
    minute,
    half: Number(hour) < 12 ? "AM" : "PM",
  };
}

/** Writes "14:05" again. */
export const joinClock = ({ hour, minute, half }: Clock) =>
  `${String((hour % 12) + (half === "PM" ? 12 : 0)).padStart(2, "0")}:${minute}`;

/** "14:05" becomes "2:05 PM". */
export function sayClock(value: string) {
  const { hour, minute, half } = splitClock(value);
  return `${hour}:${minute} ${half}`;
}

// Written by hand, because servers and browsers spell AM and PM differently.
export const formatClock = (date: Date | string, timeZone: string) =>
  sayClock(toLocalInput(date, timeZone).slice(11));

export const formatDateTime = (date: Date | string, timeZone: string) =>
  `${new Intl.DateTimeFormat("en-GB", {
    timeZone,
    day: "numeric",
    month: "short",
  }).format(new Date(date))}, ${formatClock(date, timeZone)}`;

/** "2026-12-30" becomes "Wednesday 30 December 2026". */
export const formatDay = (day: string) =>
  new Intl.DateTimeFormat("en-GB", {
    timeZone: "UTC",
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  })
    .format(new Date(`${day}T00:00:00Z`))
    .replace(",", "");

export function isTimeZone(value: string) {
  try {
    new Intl.DateTimeFormat("en-GB", { timeZone: value });
    return true;
  } catch {
    return false;
  }
}
