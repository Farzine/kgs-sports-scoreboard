# Initial architecture

This records the decisions made before building. `ARCHITECTURE.md` describes the finished system.

## Approaches considered

| Question                       | Chosen                                                                                                                                                    | Rejected, and why                                                                                                                                            |
| ------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| How do winners advance?        | Each match side stores where its player comes from ("winner of match X", "1st in group A"). One pure function works out every slot again after any change | Copying the winner forward when a match ends, as the legacy app does. Corrections then need special undo code for every path                                 |
| How are standings stored?      | Not stored. Always calculated from finalised matches                                                                                                      | Counters. They drift and cannot be corrected                                                                                                                 |
| One score schema or many?      | One match collection. The score payload belongs to the sport and is validated by that sport's engine                                                      | A generic `score1/score2`, which cannot hold table tennis games or race times. Five separate collections, which repeat scheduling and progression five times |
| How do public pages stay live? | Browsers poll a tiny revision endpoint that the CDN caches for a second, and refresh only when it changes                                                 | Server-Sent Events and WebSockets. They hold one function open per viewer on Vercel, drop at the time limit, and still need polling as the fallback          |
| Sign-in                        | Random session tokens, stored hashed in MongoDB, with Node's own scrypt                                                                                   | next-auth, whose password provider cannot revoke sessions and is still a beta for the App Router                                                             |

## Shape

```
Event
 └ Competition      sport, format, rules
    ├ Entry         a person, pair or team taking part
    └ Match         duel (two sides) or field (many entries in one round or heat)
```

- `src/sports/*` holds the scoring engines. No database, no React.
- `src/tournament/*` holds draws, standings, Swiss pairing, cut lines and progression. Also pure.
- `src/server/*` holds database access, sign-in, permissions and services.
- `src/app/*` holds pages. They read through `src/server` and write through Server Actions.

## Consistency

Every change to a competition runs in one MongoDB transaction that first increments the competition's revision. Two simultaneous changes therefore conflict and one retries. Matches also carry a version, so a stale form is rejected instead of overwriting newer scores.

## Versions

Next.js 16.5, React 19.3, Mongoose 9, Zod 4, Tailwind 4. TypeScript stays on 6.0 because typescript-eslint does not support 7 yet.
