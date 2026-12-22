# Legacy audit

Source: `old_version/kite-scoreboard` (read-only) and the deployed site at kite-scoreboard.vercel.app, reviewed on 22 December 2026. The deployed site was only read, never written to.

## What it is

Next.js 15 App Router, Mongoose 8, Tailwind 3, shadcn components, next-auth 5 beta. About 10,500 lines. Three competitions: FIFA (groups and knockout), darts (elimination rounds) and table tennis (groups and knockout). There is no chess, no NFS and no concept of an event, participant or schedule.

| Area              | How it works                                                                                                               |
| ----------------- | -------------------------------------------------------------------------------------------------------------------------- |
| Knockout          | 15 seeded matches (R16 to final) linked by `nextMatchId` and `winnerDestinationSlot`                                       |
| Groups            | One document per group, A to H, holding a counter row per player                                                           |
| Group to knockout | Button that writes 1A v 2B, 1C v 2D and so on into the R16 matches                                                         |
| Darts             | One document with rounds. Ending a round keeps `ceil(50%)` plus everyone tied on the cut score, and stops at three players |
| Players           | Plain name strings, copied from match to match                                                                             |
| Slideshow         | Iframes that rotate through the public pages, with keyboard controls                                                       |
| Sign-in           | One username and password compared with environment variables                                                              |

## Security problems

These probably affect the deployed site too, because it runs this code.

1. **Anyone can change results.** `middleware.ts` protects only `/admin`. The 12 mutating routes under `/api/groups`, `/api/tt-groups` and `/api/matches`, and every Server Action, never check for a session.
2. **Sign-in has fallback credentials in the source.** `auth.config.ts` uses built-in values when the environment variables are missing. Passwords are compared as plain text and sign-in attempts are not limited.
3. Error messages from the database are returned to the browser.

## Correctness problems

1. **Group results are counters, not matches.** Submitting the same result twice counts it twice, and a wrong result cannot be corrected.
2. **A correction leaves the bracket wrong.** Resetting a match clears only the next match. Anything further along keeps the old player.
3. Winner advancement is several separate writes with no transaction. A failure halfway leaves the bracket half updated.
4. A match can be marked completed without a score, and level knockout scores are rejected with no way to enter penalties.
5. The README describes a third-place match. The model, seed and UI do not have one.
6. Table tennis is scored with FIFA rules: single totals, draws and goal difference. Games and points are not stored.
7. Two people with the same name cannot be told apart. The live site works around this with suffixes such as "(QA)".
8. The next darts round can be produced from unscored players, because a missing score counts as 0.
9. FIFA and table tennis are near-identical copies of each other, about 2,500 lines.

## Interface problems

- The bracket columns overlap at 1440 px, and the mobile version is the same bracket stacked.
- Decorative glow, scan lines, a grid and a stripe pattern compete with the scores. Scores are 18 px.
- The colours (cyan and magenta) are unrelated to the company's lime and green-black identity.
- Loading every slide as an iframe runs six copies of the site at once.

## Decisions

| Decision           | Items                                                                                                                                      |
| ------------------ | ------------------------------------------------------------------------------------------------------------------------------------------ |
| **Reuse the idea** | Mirrored bracket. Winner links between matches. 1A v 2B seeding. Darts top half with cut-line ties included. Keyboard-controlled slideshow |
| **Reimplement**    | Bracket progression, group standings, darts rounds, sign-in, slideshow, all pages                                                          |
| **Improve**        | Corrections that repair the whole bracket. Real table tennis scoring. Penalties and extra time. Tie-break rules that can be configured     |
| **Remove**         | Counter-based standings. Name strings as identity. Copy-pasted sport modules. Fallback credentials. Glow and scan-line effects             |
| **Add**            | Events, participants, teams, schedule, chess, NFS, roles, audit log, championship leaderboard, third-place match, live updates             |

No legacy data is migrated. Old results have no match records behind them, so they cannot be converted reliably.
