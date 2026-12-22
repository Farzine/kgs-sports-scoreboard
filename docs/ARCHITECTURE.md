# Architecture

```mermaid
flowchart TB
  subgraph browser[Browser]
    public[Public pages and TV display]
    desk[Admin area and score desk]
  end
  subgraph server[Next.js server]
    live["/api/live, cached for one second"]
    pages[Server Components]
    actions["Server Actions, action()"]
    services[Services, authorize]
    mutate["mutateCompetition()"]
    engines["Pure logic: src/sports, src/tournament"]
  end
  db[(MongoDB)]
  public -->|every 2 s| live
  public --> pages
  desk --> actions --> services --> mutate --> db
  mutate --> engines
  pages --> engines
  pages --> db
  live --> db
```

## Folders

| Folder                      | Holds                                                                   | May use          |
| --------------------------- | ----------------------------------------------------------------------- | ---------------- |
| `src/sports`                | One scoring engine per sport                                            | Nothing else     |
| `src/tournament`            | Draws, standings, Swiss pairing, cuts, progression, final order, points | `src/sports`     |
| `src/lib`                   | Time, CSV, constants, form schemas                                      | The two above    |
| `src/server`                | Database, sign-in, permissions, services, the views that pages read     | Everything above |
| `src/components`, `src/app` | Interface                                                               | Everything above |

`src/sports` and `src/tournament` know no database, no React and no clock. ESLint enforces it. That makes every rule testable in milliseconds.

## The model

An **event** has **competitions**. A competition has **entries** (a person, a pair or a team) and **matches**. A match is one of two kinds:

- a **duel** between two sides: FIFA, chess, table tennis, head-to-head races and darts
- a **field** where many entries are ranked together: time trials, heats, darts rounds

The score inside a match belongs to the sport. Its engine checks it with its own schema.

## Progression

This is the most important decision in the code. A winner is never copied into the next match. Instead, each side of a match stores where its player comes from: "winner of KO-R1-M1", "second in group B".

`reconcile()` works out every place again from the results, after every change. It also creates the next Swiss or ranked round when one is due. It returns:

- the matches as they should be
- `discards`: matches whose scores would be lost, which the organiser has to agree to
- `ties`: complete ties that only an organiser can settle

Running it twice changes nothing. Corrections, resets and reopened matches need no undo code of their own.

Standings are never stored either. They are always counted from the final results.

## Changing a competition

Every change goes through `mutateCompetition()`:

1. It starts a transaction and raises the competition's revision first. Two simultaneous changes therefore collide, and MongoDB runs the second one again on top of the first.
2. The service changes matches in memory.
3. `reconcile()` moves people. If scores would be lost and nobody agreed yet, everything stops with the error `confirm` and the list of matches.
4. Only what differs is written, with the audit entries in the same transaction.
5. The event's revision goes up, which tells open pages to refresh.

Each match, and each player in a ranked round, also has a version. A form that was opened before someone else saved is refused instead of overwriting newer scores.

## Reading

Pages read `CompetitionView` objects, built in `src/server/views.ts`. Public pages get them only through `src/server/public.ts`, which leaves out drafts and unpublished competitions and never loads email addresses. The result is kept in memory until the event's revision changes.

## Live updates

Pages ask `/api/live` for the revision every two seconds, or every fifteen when they are in the background. If it changed, the page renders again on the server and React updates what is different. This works on Vercel without a second service, survives a lost connection, and costs the database about one read per second. WebSockets or Server-Sent Events would hold a function open for every viewer.

## Score desk

`Draft` in `src/components/scoring/draft.ts` holds what the scorekeeper sees. Taps show at once and are saved a moment later, one save at a time. News from the server never replaces something that is not saved yet. After a lost connection it tries again by itself.

## Sign-in and permissions

- Passwords are hashed with scrypt. A session is a random token; the database holds only its hash. The cookie is `httpOnly`, `sameSite=lax` and `secure` in production, and lasts 24 hours.
- Sign-in attempts are limited per address, per account and for both together. The counts are in the database, so they hold over several servers. The address comes from the `x-real-ip` header, which Vercel sets.
- `src/proxy.ts` only sends signed-out visitors to the sign-in page. It is not the protection.
- The protection is in the services: each one takes the user first and calls `authorize()`. The event and competition it checks come from the stored document, never from the request.
- Every Server Action goes through `action()`, which checks the session, validates the input with Zod and turns errors into messages that are safe to show.

## Interface

Colours, sizes and spacing are tokens in `src/app/globals.css`. Red means live and gold means champion, nothing else. Scores use Saira with figures of equal width, text uses Urbanist.

Every sport has a colour. `data-sport` on an element colours everything inside it. `data-page-sport` colours the whole page, header and footer included. Components use `primary`, `card` and `border` as usual and need to know nothing about it.

A sport page opens at the stage that is being played: tables for groups, a bracket for the knockout. The TV display at `/display` never mixes two sports on one screen, and `/display?sport=chess` stays on one sport.

The 3D objects are drawn with Three.js on one shared stage (`src/components/brand/three/stage.ts`). Their physics is plain code in `src/lib/physics.ts`, runs in fixed steps and has unit tests. The objects have real measures. They load after the page, only on screens of 768 px and wider, and not when the visitor asks for less motion or less data. Everyone else sees a picture of the same model.

The pictures in `public/brand/sports` are made from the models. After changing a model, run `npx tsx scripts/render-emblems.ts chrome`.

## Adding a sport

1. Write `src/sports/<sport>.ts` with a `SportModule`: rules, score schema, winner, tally. Add the unit tests.
2. Add it to `SPORTS` in `types.ts` and to `sports` in `index.ts`.
3. Add a score form in `src/components/scoring`, its settings in `competition-form.tsx`, a colour in `globals.css`, a 3D object in `src/components/brand/three` and its pose in `scripts/emblem-poses.ts`.

TypeScript points to every place that is still missing.

## Left out on purpose

| Not used                    | Why                                                                                   |
| --------------------------- | ------------------------------------------------------------------------------------- |
| next-auth                   | Its password sign-in cannot end sessions early, which a lost phone on event day needs |
| Zustand, TanStack Query     | Server Components hold the data. The score desk needs one small class                 |
| Motion, React Three Fiber   | A few CSS animations and one object per page do not justify the download              |
| A queue or a second service | One database transaction does the work                                                |
