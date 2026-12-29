export const EVENT_STATUSES = [
  "draft",
  "upcoming",
  "live",
  "completed",
  "archived",
] as const;
export type EventStatus = (typeof EVENT_STATUSES)[number];

/** Statuses the public site may show. */
export const PUBLIC_STATUSES: readonly EventStatus[] = [
  "upcoming",
  "live",
  "completed",
];

export const EVENT_STATUS_LABELS: Record<EventStatus, string> = {
  draft: "Draft",
  upcoming: "Upcoming",
  live: "Live",
  completed: "Completed",
  archived: "Archived",
};

export const ROLES = [
  "super_admin",
  "event_admin",
  "scorekeeper",
  "viewer",
] as const;
export type Role = (typeof ROLES)[number];

export const ROLE_LABELS: Record<Role, string> = {
  super_admin: "Super admin",
  event_admin: "Event admin",
  scorekeeper: "Scorekeeper",
  viewer: "Viewer",
};

export const ROLE_HELP: Record<Role, string> = {
  super_admin: "Everything, including events and user accounts.",
  event_admin: "Runs the assigned events from setup to results.",
  scorekeeper:
    "Enters scores in the assigned competitions. Cannot change final results.",
  viewer: "Can look at the assigned events but not change them.",
};

export const DISPLAY_SECTIONS = [
  "live",
  "next",
  "results",
  "standings",
  "winners",
] as const;
export type DisplaySection = (typeof DISPLAY_SECTIONS)[number];

/** Drops what this version no longer has. Older events may still name it. */
export function knownSections(saved: readonly string[]): DisplaySection[] {
  const known = DISPLAY_SECTIONS.filter((item) => saved.includes(item));
  return known.length
    ? known.toSorted((x, y) => saved.indexOf(x) - saved.indexOf(y))
    : [...DISPLAY_SECTIONS];
}

export const DISPLAY_SECTION_LABELS: Record<DisplaySection, string> = {
  live: "Live matches",
  next: "Next matches",
  results: "Latest results",
  standings: "Tables and brackets",
  winners: "Winner announcements",
};

/** The columns of a CSV file with participants. */
export const PARTICIPANT_COLUMNS = [
  "name",
  "department",
  "designation",
  "email",
  "status",
] as const;

export const PARTICIPANT_STATUS_LABELS = {
  registered: "Registered",
  confirmed: "Confirmed",
  withdrawn: "Withdrawn",
} as const;

export const ENTRY_KIND_LABELS = {
  solo: "Individual",
  pair: "Pairs",
  team: "Teams",
} as const;

export const COMPETITION_STATUS_LABELS = {
  setup: "Setting up",
  ready: "Ready to play",
  live: "In progress",
  completed: "Finished",
} as const;
