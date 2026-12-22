---
name: sports-scoring-engine
description: Rules and method for scoring, winner calculation, ranking, tie-breaks, qualification and bracket progression. Use when changing anything in src/sports or src/tournament, or when a result, standing or bracket looks wrong.
---

# Sports scoring engine

## Two kinds of match

- **Duel**: two sides, one winner or a draw. FIFA, chess, table tennis, head-to-head NFS, darts legs.
- **Field**: many entries ranked together. NFS trials and heats, darts rounds.

## Working method

1. Find the rule in `docs/SPORTS_SCORING_RULES.md`. If it is not there, write it down first.
2. Write the failing test, with the losing case and the tied case.
3. Change the engine. `evaluate()` returns either an outcome or a list of problems, never both.
4. If progression is involved, test `reconcile()` with a finished downstream match as well.

## Progression

`reconcile()` takes the competition, entries and matches and returns the changes needed to make every slot agree with the results. It must be:

- **Idempotent**: running it on its own output returns no changes.
- **Complete**: it repairs every later round, not only the next match.
- **Honest**: a change that would discard a score is reported in `discards`, so the organiser can confirm.

## Diagnosing a wrong bracket

Check in this order: the match results, the `source` on each side, the group tie-breaks, then manual tie decisions. Fix the cause in the pure function. Never patch the stored slot.
