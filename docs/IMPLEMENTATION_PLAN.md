# Implementation plan

| Milestone              | Contents                                                       | Checked by                                               |
| ---------------------- | -------------------------------------------------------------- | -------------------------------------------------------- |
| 1. Discovery and setup | Audit, architecture, Claude Code setup, database spike         | Transaction and restart test against a local replica set |
| 2. Foundation          | Next.js, design tokens, database models, sign-in, permissions  | Integration tests for sign-in and roles                  |
| 3. Core                | Events, participants, teams, competitions, draw, schedule      | Integration tests                                        |
| 4. Sport engines       | FIFA, chess, NFS, darts, table tennis, one at a time           | Unit tests before the next sport starts                  |
| 5. Public site         | Home, sport pages, match pages, schedule, leaderboard, display | Screenshots at phone, laptop and TV sizes                |
| 6. Admin               | Dashboard, score desk, results, settings, audit log            | End-to-end tests                                         |
| 7. Refinement          | Live updates, motion, 3D trophy, accessibility, performance    | Axe checks, bundle size, reduced motion                  |
| 8. Production          | Security review, build, documentation                          | Full test run against the production build               |

`CONTEXT.md` records progress and decisions after each milestone.
