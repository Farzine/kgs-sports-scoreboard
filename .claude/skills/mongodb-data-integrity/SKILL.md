---
name: mongodb-data-integrity
description: Transactions, concurrency, indexes and audit rules for MongoDB in this project. Use when adding or changing a Mongoose model, a service that writes, an index, or anything that touches finalised results.
---

# MongoDB data integrity

## Writing

- Changes to a competition, its entries or its matches go through `mutateCompetition()`. It opens the transaction, increments the revision so parallel changes conflict, saves, writes the audit entry and bumps the event revision that live pages watch.
- Pass the session to every query inside a transaction. A query without it does not see the transaction's own writes.
- Send the `version` the form was loaded with. A mismatch is a conflict the person must see, not something to retry.
- Do not call external services or do slow work inside a transaction. It may run more than once.

## Models

- Put uniqueness in an index. A check followed by an insert is a race.
- Keep the index list in `docs/DATABASE_SCHEMA.md` in step with the models.
- Never store something that can be calculated from match results.

## Finalised results

Finalised matches are changed only by reopening or correcting them, which records the state before and after. Audit entries are never updated or deleted.

## Testing

Use the real replica set from `tests/helpers/db.ts`. Mocked models hide transaction and index mistakes.
