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
| 10  | Real sport colours, new kite, navigation, motion, speed     | Done  |
| 11  | 2026 match ball, kite with its flyer, champions, AM and PM  | Done  |
| 12  | Groups by drag and drop, double elimination, chess groups   | Done  |
| 13  | Need for Speed in groups: 6, 4, 2, then a final of four     | Done  |

## Where things are

- `src/sports`: one engine per sport. `src/tournament`: draws, standings, `reconcile()`, placements.
- `src/server`: services. Each takes the user first and calls `authorize()`.
- `src/server/views.ts` turns documents into the view objects that pages use. `src/server/public.ts` limits them to published data. `src/server/workspace.ts` loads them for the admin area.
- `src/components/scoring`: one score form per sport. `draft.ts` holds unsaved scores.
- `src/components/admin/run.tsx`: `useRun()` calls a Server Action, shows the outcome and asks before scores are cleared.
- `src/lib/progress.ts` says how far a competition is, who leads and who won. The event cards, the step path and the podium use it.
- `src/components/brand/three`: one moving 3D object per sport and the kite, run by `worker.ts` away from the page. `src/lib/physics.ts` holds their physics. Their pictures are in `src/assets/sports`. `flyer.ts` is the person with the kite, `football-skin.ts` the print of the 2026 match ball.
- `src/server/live.ts` hears about new scores from MongoDB. `/api/live/stream` passes them on to open pages, `/api/live` is the safety net.
- `src/server/correct-csv.ts` has an AI model at OpenRouter tidy a CSV file. It only proposes: `import-form.tsx` shows the changes, and `importParticipants()` saves after a person agrees. The model is the constant `MODEL`.
- `tests/integration` runs the services against a real replica set. `tests/e2e` runs the production build with demo data.

## Good to know

- The user set the priority of the sports in December 2026: table tennis, FIFA, chess, Need for Speed, darts. `SPORTS` in `src/sports/types.ts` holds it, and every list follows it. Lists by time of day stay in the order of the day.
- Cards, sport pages, the menu and the TV display have no coloured line along the top, and there is no bar for the scroll position. The user found them tiring to look at. The bar at the bottom of the TV display, which shows when the next screen comes, stays.
- Every competition has its own champion, shown on `/champions`. The ranking across competitions was removed at the user's request in December 2026. Old events may still hold its settings, which are ignored. `/leaderboard` redirects.
- The time of day is shown with AM and PM. Forms use `DateTimeInput`, because the time field of a browser follows the language of the computer.
- A participant has no team. The user asked for that on 29 December 2026, because one person can be in several teams. A team is an entry of a competition with a name and its players. The collection `teams` is only read, to name entries from before.
- Decided by the user on 29 December 2026 for table tennis, FIFA and chess: everyone who gets through the groups starts in the upper bracket, and match 2 of the final is skipped when the upper player wins match 1. Need for Speed and darts keep single elimination.
- The user asked on 29 December 2026 for automatic matches and times, with changes by an organiser on top. `src/server/schedule.ts` plans every new match. Making the draw stays a click, because it closes the entries.
- The user asked on 29 December 2026 for Need for Speed in groups: 6 groups of up to 4, filled by hand, then 4, then 2, then a final of 4, with the best 2 of each group going on. It is the cut `groups` of the format `rounds`, for sports with `groupRounds`. Darts has it as a choice. `nextGroups()` fills later rounds, `arrangeGroups()` with `round` changes them.
- The user asked on 29 December 2026 for draws by hand in all sports. `manual-draw.tsx` sends the pairs of round 1 of a knockout or Swiss to `makeDraw()`. The first Swiss round is never paired again by `reconcile()`.
- The user gave a picture of the bracket for chess with 6 groups, 2 through and double elimination, on 29 December 2026. It is `CHESS_SIX_GROUPS` in `draw.ts`. Other sports and other group counts must not follow it. `matchNumbers()` in `numbers.ts` gives every chess double elimination its match numbers, names and playing order, and `RoundColumns` in `bracket.tsx` draws it from left to right.
- The user asked on 29 December 2026 for a bracket that admins can edit, and a TV display that fits every screen with clear text. `editMatch()` stores a chosen player as `fixed` beside the source, so `reconcile()` still works out every place. `BracketEditor` is the dialog. On the TV, use the variants `tv:` and `phone:` from `globals.css`, mark a name with `data-fit` so that it stays complete and on one line, and keep `Fit` around every screen.
- The user asked on 30 December 2026 to add and remove players after the draw in every sport, to keep groups as they are when players or groups are added, and to delete groups. The rules are in `src/tournament/change.ts`. `enter()`, `removeEntry()` and `replaceMatches()` in `competitions.ts` save them. `autoGroups` counts only while there is one group.
- Groups are arranged in `group-board.tsx` and saved by `arrangeGroups()`, before the draw and after it until the first score. Groups that are not drawn yet are not public.
- `data/kite-games-studio-team.csv` lists the 84 people from the "Our Team" tabs of kitegamesstudio.com on 29 December 2026, in the format of the import. The tab is the department. Capitals and spaces were tidied, spellings were not touched.
- The key for OpenRouter is called `OPENROUTE_API_KEY`, without an R at the end of the first word. The user chose the name. Without it the import works as before and says that the AI is off.
- `old_version/` is never changed. It exists only on the computer where the app was first built. `docs/LEGACY_AUDIT.md` holds what was learned from it.
- `main` holds everything up to milestone 13 (29 December 2026). Commit and push when the user asks.
- `.env.local` belongs to the user and points to a remote database. Set `MONGODB_URI` yourself for every script, server or build, so that tests and demo data never reach it.
- The demo draw is the same every time. Browser tests rely on some of its matches. A change to `scripts/seed-demo.ts` or to the draws can change who plays whom.
- An organiser's order for a tie counts only for exactly the players it was made for (`tieDecisions`).
- Players are seeded in the order in which they were added to a competition.
- TypeScript stays on 6.x until typescript-eslint supports 7.

## Open points

- Deploying is up to the user.
- On 22 December 2026 a test run of `admin:create` added a super admin `setup-check@example.com` to the remote database that `.env.local` pointed to at that time. Its password is lost, so nobody can sign in with it. It should be removed when the user agrees.
- The AI correction of CSV files has not been tried with the real service yet, only with made-up answers. Only the user has the key.
- An address without a database name puts the data in a database called `test`. The user was told and may have fixed it since.
- Not tested on Vercel. On a laptop, with a database 45 ms away, 200 connected spectators all had a new score within 1.3 seconds of the tap, and one spectator after about 1.1 seconds.
- The colours of FIFA and Need for Speed are our choice from their public artwork. Neither publishes a list of colour codes.
- The old site's admin routes and Server Actions do not check who is calling. See `docs/LEGACY_AUDIT.md`.
