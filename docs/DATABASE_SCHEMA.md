# Database

MongoDB, defined in `src/server/models.ts`. Every document also has `_id`, and most have `createdAt` and `updatedAt`.

```mermaid
erDiagram
  EVENT ||--o{ PARTICIPANT : registers
  EVENT ||--o{ COMPETITION : has
  COMPETITION ||--o{ ENTRY : has
  COMPETITION ||--o{ MATCH : has
  ENTRY }o--o{ PARTICIPANT : "one, two or a team"
  USER ||--o{ SESSION : has
  EVENT ||--o{ AUDIT : logs
```

## events

| Field                          | Meaning                                                                 |
| ------------------------------ | ----------------------------------------------------------------------- |
| `slug`, `title`, `description` | `slug` is unique                                                        |
| `date`, `timezone`, `venue`    | `date` is a calendar day such as `2026-12-30`                           |
| `status`                       | draft, upcoming, live, completed, archived                              |
| `featured`                     | Shown on the public site. A unique index allows only one                |
| `sports`                       | Sports that are switched on                                             |
| `display`                      | TV: `sections`, `seconds`, `message`                                    |
| `revision`                     | Goes up with every change a spectator could see. `/api/live` returns it |

## participants

A participant has `name`, `department`, `designation` (job title, optional), `email`, `imageUrl` and `status` (registered, confirmed, withdrawn). An email address is unique inside an event when it is set. It never leaves the admin area.

## competitions

| Field                               | Meaning                                                                                                                                                                                                                             |
| ----------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `sport`, `format`, `entryKind`      | What is played and who enters: solo, pair or team                                                                                                                                                                                   |
| `rules`                             | Settings of the sport, checked by its engine                                                                                                                                                                                        |
| `structure`                         | Groups, places that go through, whether their number follows the entries, single or double elimination, points, tie-breaks, Swiss rounds, cut (a share, a number, or the best of each group with the groups per round), heats, runs |
| `tieDecisions`                      | Orders an organiser set for complete ties, as a list for every table. Each order counts only for exactly those entries                                                                                                              |
| `status`                            | setup (no draw), ready, live, completed (results confirmed)                                                                                                                                                                         |
| `published`                         | Visible to the public                                                                                                                                                                                                               |
| `placements`, `confirmedAt`         | The final order. Filled only by confirming the results                                                                                                                                                                              |
| `matchMinutes`, `startsAt`, `venue` | Used to plan the schedule                                                                                                                                                                                                           |
| `revision`, `lockedUntil`           | Keep simultaneous changes apart                                                                                                                                                                                                     |

## entries

One place in a competition: `participantIds`, `label` (the name of a team, or a pair's own name), `seed`, `group`. A team exists only in its competition, so one person can be in different teams. The unique index on competition and participant, for entries with `exclusive`, stops anyone from being registered twice. "The same person may enter more than once" switches `exclusive` off.

`group` can be set before the draw, when an organiser arranges the groups. The order inside a group is the order of the seeds. For ranked rounds it is the group of round 1. Later groups are only in the matches.

## matches

| Field                                 | Meaning                                                                            |
| ------------------------------------- | ---------------------------------------------------------------------------------- |
| `key`                                 | Name inside the competition, such as `KO-R1-M2`. Unique, and used by `source`      |
| `stage`, `round`, `position`, `group` | Place in the tournament: group, knockout, swiss, round or extra                    |
| `sides`                               | Two for a duel: `source` says where the player comes from, `entryId` who it is now |
| `field`                               | Everyone in a ranked round: `entryId`, `data`, `version`                           |
| `status`, `score`, `result`           | scheduled, live, completed. `result` is set only when it is final                  |
| `scheduledAt`, `venue`, `note`        | Schedule                                                                           |
| `version`                             | Goes up with every change, so an old form cannot overwrite a newer score           |

A double elimination uses the keys `KO-U` (upper bracket), `KO-L` (lower bracket), `KO-F1` and `KO-F2` (final). `round` is the order of play over both brackets. `bracketPart()` reads the key. A side of a knockout match can have `fixed`, the entry an organiser put there. `source` stays, and `reconcile()` removes `fixed` when the results give the same entry. `KO-F2` exists only while it is needed.

### Scores by sport

| Sport          | Duel                                         | Ranked round                                            |
| -------------- | -------------------------------------------- | ------------------------------------------------------- |
| FIFA           | `goals`, `extra`, `pens`, each `{ a, b }`    |                                                         |
| Chess          | `white`, `result`, `tiebreak`, `pgn`, `link` |                                                         |
| Need for Speed | one run for `a` and one for `b`              | `status`, `timeMs`, `penaltyMs`, `bestLapMs`, `vehicle` |
| Darts          | `legs`, each with the turns of `a` and `b`   | `turns`, `absent`                                       |
| Table tennis   | `games`, each `{ a, b }`                     |                                                         |

Times are whole milliseconds.

## audits

`action`, `summary`, `before`, `after`, `userName`, `at`, and the event, competition and match it belongs to. Entries are only ever added. A match can be restored from the `before` of its entries.

## users, sessions, attempts

`users` holds the role, the assigned events and competitions, and a scrypt hash that normal queries do not load. `sessions` holds only the hash of the token. `sessions` and `attempts` (the sign-in limit) are removed by MongoDB when they expire.

## Not stored

Standings, rankings, brackets and champions. They are counted from the final results each time, so they cannot drift.

Events saved before 23 December 2026 can still hold a `leaderboard` field and a TV section of that name. Both are ignored.
