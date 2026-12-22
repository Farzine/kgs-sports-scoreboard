---
name: scoreboard-testing
description: How to test this project: which level a test belongs to, how to run the suites, and the scenarios that must stay covered. Use when writing or running tests, or before calling work finished.
---

# Testing

| Level       | Command                    | For                                                                         |
| ----------- | -------------------------- | --------------------------------------------------------------------------- |
| Unit        | `npm run test:unit`        | Engines, standings, draws, progression                                      |
| Integration | `npm run test:integration` | Services against a real replica set: permissions, transactions, conflicts   |
| End to end  | `npm run test:e2e`         | What an organiser and a spectator actually do, against the production build |

Run a single file with `npx vitest run path/to/file`.

## Always covered

Equal scores, shootouts, chess draws, cut-line ties, NFS penalties and DNF, deuce, missing participants, the same result sent twice, a stale form, and a reopened match with later rounds already played.

## Method

- Fix a bug by first writing the test that shows it.
- Test through the public function, not internals.
- For visual work, run `npm run test:e2e -- visual` and look at the images in `test-results/visual`.
- Report failures with their output. Do not weaken an assertion to get a pass.
