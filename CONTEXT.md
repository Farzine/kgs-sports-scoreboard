# Current state

Read this first. Update it at the end of every milestone.

## Milestones

| #   | Milestone                                                   | State |
| --- | ----------------------------------------------------------- | ----- |
| 1   | Audit, requirements, Claude Code setup                      | Done  |
| 2   | Foundation: database, auth, permissions, audit log          | Done  |
| 3   | Sport engines, draws, standings, progression, services      | Done  |
| 4   | Server Actions, live endpoint, setup scripts, demo data     | Done  |
| 5   | Design system and public site                               | Done  |
| 6   | Admin area and score desk                                   | Done  |
| 7   | TV display                                                  | Done  |
| 8   | End-to-end tests, visual review, documentation, final audit | Done  |
| 9   | Clearer interface: champions, sport colours, TV, 3D objects | Done  |

## Where things are

- `src/sports`: one engine per sport. `src/tournament`: draws, standings, `reconcile()`, placements.
- `src/server`: services. Each takes the user first and calls `authorize()`.
- `src/server/views.ts` turns documents into the view objects that pages use. `src/server/public.ts` limits them to published data. `src/server/workspace.ts` loads them for the admin area.
- `src/components/scoring`: one score form per sport. `draft.ts` holds unsaved scores.
- `src/components/admin/run.tsx`: `useRun()` calls a Server Action, shows the outcome and asks before scores are cleared.
- `src/lib/progress.ts` says how far a competition is, who leads and who won. The event cards, the step path and the podium use it.
- `src/components/brand/three`: one moving 3D object per sport and the kite. `src/lib/physics.ts` holds their physics.
- `tests/integration` runs the services against a real replica set. `tests/e2e` runs the production build with demo data.

## Good to know

- `old_version/` is never changed. It exists only on the computer where the app was first built. `docs/LEGACY_AUDIT.md` holds what was learned from it.
- Work happens on the branch `kite-championship`. The interface changes of milestone 9 are on `ui-issues`. `main` still holds only the first commit. Commit and push when the user asks.
- `.env.local` belongs to the user and points to a remote database. Set `MONGODB_URI` yourself for every script, server or build, so that tests and demo data never reach it.
- The demo draw is the same every time. Browser tests rely on some of its matches. A change to `scripts/seed-demo.ts` or to the draws can change who plays whom.
- An organiser's order for a tie counts only for exactly the players it was made for (`tieDecisions`).
- Players are seeded in the order in which they were added to a competition.
- TypeScript stays on 6.x until typescript-eslint supports 7.

## Open points

- Merging `kite-championship` into `main` and deploying are up to the user.
- On 22 December 2026 a test run of `admin:create` added a super admin `setup-check@example.com` to the remote database that `.env.local` pointed to at that time. Its password is lost, so nobody can sign in with it. It should be removed when the user agrees.
- An address without a database name puts the data in a database called `test`. The user was told and may have fixed it since.
- Not tested on the real Atlas cluster or on Vercel. On a laptop, 200 spectators polling the production build for 20 seconds caused no errors (95% of polls under 0.15 s, 95% of pages under 0.35 s).
- The old site's admin routes and Server Actions do not check who is calling. See `docs/LEGACY_AUDIT.md`.
