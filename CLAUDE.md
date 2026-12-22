# Kite Championship

Multi-sport event platform and live scoreboard for Kite Games Studio. Read `CONTEXT.md` first for current state, and `docs/ARCHITECTURE.md` before structural changes.

## Commands

- `npm run db` starts a local MongoDB replica set (no install needed). Keep it running.
- `npm run dev` serves on port 3100. Leave whatever runs on port 3000 alone.
- `npm run check` runs types, lint, unit and integration tests. `npm run test:e2e` runs Playwright against a production build.
- Do not run the build, Playwright and Vitest at the same time. They need more memory than an 8 GB laptop has.

## Rules

- `.env.local` belongs to the user and may point to the real event database. Set `MONGODB_URI` to the local database yourself for every script, server or build you run: `mongodb://127.0.0.1:27027/kite-championship?replicaSet=kite`. Write to a remote database only when the user asks for exactly that.
- Never change `old_version/`. A hook blocks it. The folder is not in the repository, so it may be missing.
- Next.js 16 differs from older versions. Read `node_modules/next/dist/docs/` before using an API you are unsure about. Middleware is `src/proxy.ts`.
- `src/sports` and `src/tournament` are pure: no database, no React, no `Date.now()`.
- Standings and bracket slots are derived from match results by `reconcile()`. Never write a winner into the next match by hand.
- Every Server Action goes through `action()` in `src/server/action.ts`, which checks the session and turns errors into safe messages. Every service function calls `authorize()`.
- Every competition change goes through `mutateCompetition()`. It provides the transaction, the revision bump and the audit entry.
- Public pages read only through `src/server/public.ts`, which leaves out unpublished data.
- Colours, type sizes and spacing come from tokens in `src/app/globals.css`.
- Finish a change with tests for its rules and `npm run check`.
