---
name: scoreboard-architecture
description: How this codebase is layered and where new code belongs. Use when adding a sport, a competition format, a page or a service, or when changing how data flows between layers.
---

# Scoreboard architecture

Read `docs/ARCHITECTURE.md` for the full picture. The short version:

| Layer                           | Folder                      | May import                                                             |
| ------------------------------- | --------------------------- | ---------------------------------------------------------------------- |
| Scoring engines                 | `src/sports`                | nothing above it                                                       |
| Draws, standings, progression   | `src/tournament`            | `src/sports`                                                           |
| Database, permissions, services | `src/server`                | both of the above                                                      |
| Pages and components            | `src/app`, `src/components` | everything, but server modules only from Server Components and actions |

## Adding a sport

1. Add its id to `SPORTS` in `src/sports/types.ts`. TypeScript then lists every place that needs it.
2. Write the engine in `src/sports/<sport>.ts`: config schema, score schema, `evaluate`, display. Write its tests first.
3. Register it in `src/sports/index.ts`.
4. Add the score form in `src/components/scoring`, the display in `src/components/sports`, and an emblem.
5. Extend `scripts/seed-demo.ts` and `docs/SPORTS_SCORING_RULES.md`.

Scheduling, progression, audit, live updates and the champions page need no changes. If they seem to, the engine interface is probably being bypassed.

## Before adding a dependency

Check whether Node, React, Next.js or an installed package already does it.
