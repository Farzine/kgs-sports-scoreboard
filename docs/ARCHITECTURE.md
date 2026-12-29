# Architecture

```mermaid
flowchart TB
  subgraph browser[Browser]
    public[Public pages and TV display]
    desk[Admin area and score desk]
  end
  subgraph server[Next.js server]
    live["/api/live/stream, and /api/live as a safety net"]
    pages[Server Components]
    actions["Server Actions, action()"]
    services[Services, authorize]
    mutate["mutateCompetition()"]
    engines["Pure logic: src/sports, src/tournament"]
  end
  db[(MongoDB)]
  live -->|a change, at once| public
  public --> pages
  desk --> actions --> services --> mutate --> db
  mutate --> engines
  pages --> engines
  pages --> db
  db -->|change stream| live
```

## Folders

| Folder                      | Holds                                                               | May use          |
| --------------------------- | ------------------------------------------------------------------- | ---------------- |
| `src/sports`                | One scoring engine per sport                                        | Nothing else     |
| `src/tournament`            | Draws, standings, Swiss pairing, cuts, progression, final order     | `src/sports`     |
| `src/lib`                   | Time, CSV, constants, form schemas                                  | The two above    |
| `src/server`                | Database, sign-in, permissions, services, the views that pages read | Everything above |
| `src/components`, `src/app` | Interface                                                           | Everything above |

`src/sports` and `src/tournament` know no database, no React and no clock. ESLint enforces it. That makes every rule testable in milliseconds.

## The model

An **event** has **competitions**. A competition has **entries** (a person, a pair or a team) and **matches**. A match is one of two kinds:

- a **duel** between two sides: FIFA, chess, table tennis, head-to-head races and darts
- a **field** where many entries are ranked together: time trials, heats, darts rounds

The score inside a match belongs to the sport. Its engine checks it with its own schema.

## Progression

This is the most important decision in the code. A winner is never copied into the next match. Instead, each side of a match stores where its player comes from: "winner of KO-R1-M1", "second in group B".

`reconcile()` works out every place again from the results, after every change. It also creates the next Swiss or ranked round when one is due, and the second match of a double elimination final. It returns:

- the matches as they should be
- `discards`: matches whose scores would be lost, which the organiser has to agree to
- `ties`: complete ties that only an organiser can settle

Running it twice changes nothing. Corrections, resets and reopened matches need no undo code of their own.

Standings are never stored either. They are always counted from the final results.

## Changing a competition

Every change goes through `mutateCompetition()`. New matches get their time there too, from `planNewMatches()` in `src/server/schedule.ts`, which uses the pure `planMatches()`:

1. It starts a transaction and raises the competition's revision first. Two simultaneous changes therefore collide, and MongoDB runs the second one again on top of the first.
2. The service changes matches in memory.
3. `reconcile()` moves people. If scores would be lost and nobody agreed yet, everything stops with the error `confirm` and the list of matches.
4. Only what differs is written, with the audit entries in the same transaction.
5. The event's revision goes up, which tells open pages to refresh.

Each match, and each player in a ranked round, also has a version. A form that was opened before someone else saved is refused instead of overwriting newer scores.

## Reading

Pages read `CompetitionView` objects, built in `src/server/views.ts`. Public pages get them only through `src/server/public.ts`, which leaves out drafts and unpublished competitions and never loads email addresses. The result is kept in memory until the event's revision changes.

## Live updates

An open page holds one connection to `/api/live/stream` (Server-Sent Events). Each server watches the events in MongoDB with a single change stream (`src/server/live.ts`), however many people are connected, and passes on the new revision the moment a score is saved. The page then renders again on the server and React updates what is different. The refreshes are spread over 150 ms, so that a full room does not arrive at once.

Polling `/api/live` is the safety net: every 15 seconds while the stream is open, every 2 seconds without one. That covers a proxy that blocks streams, a full server (it accepts 1,500 connections, then answers 503) and a lost connection. A page in the background closes its stream. The server ends each stream after 285 seconds, before the time limit of the function, and the browser connects again by itself.

## Score desk

`Draft` in `src/components/scoring/draft.ts` holds what the scorekeeper sees. Taps show at once and are saved a moment later, one save at a time. News from the server never replaces something that is not saved yet. After a lost connection it tries again by itself.

## Sign-in and permissions

- Passwords are hashed with scrypt. A session is a random token; the database holds only its hash. The cookie is `httpOnly`, `sameSite=lax` and `secure` in production, and lasts 24 hours.
- Sign-in attempts are limited per address, per account and for both together. The counts are in the database, so they hold over several servers. The address comes from the `x-real-ip` header, which Vercel sets.
- `src/proxy.ts` only sends signed-out visitors to the sign-in page. It is not the protection.
- The protection is in the services: each one takes the user first and calls `authorize()`. The event and competition it checks come from the stored document, never from the request.
- Every Server Action goes through `action()`, which checks the session, validates the input with Zod and turns errors into messages that are safe to show.

## Interface

Colours, sizes and spacing are tokens in `src/app/globals.css`. The live sign is a filled, leaning plate and nothing else looks like it. Gold means champion. Scores, titles and navigation use Saira Semi Condensed, text uses Urbanist.

Every sport wears the colours of the real thing:

| Sport          | Colours                                                                     |
| -------------- | --------------------------------------------------------------------------- |
| FIFA           | Blue, green and red of the three World Cup hosts of 2026                    |
| Chess          | The light and dark squares of a wooden board                                |
| Need for Speed | Hot pink, violet and cyan neon, after Need for Speed Heat                   |
| Darts          | Black and cream beds, red and green rings                                   |
| Table tennis   | The red and the black side of a bat, the white ball. Its live sign is white |

Four tokens describe a sport: `--sport` for text and buttons, `--tone` for surfaces, `--stripe` for the bar at the bottom of the TV display, `--pattern` for large areas. `data-sport` on an element colours everything inside it. `data-page-sport` colours the whole page, header and footer included. Components use `primary`, `card` and `border` as usual and need to know nothing about it.

Phones and tablets have the main links in a bar at the bottom of the screen. The admin area has a bar on phones, a rail from 768 px and a full menu from 1280 px.

Pages come in with a React `<ViewTransition>` (`page-motion.tsx`). A new score draws the same page again and moves only the score. All motion is CSS and stops when the visitor asks for less.

A sport page opens at the stage that is being played: tables for groups, a bracket for the knockout. The champions page shows one champion for each competition. There is no ranking across competitions. The TV display at `/display` never mixes two sports on one screen, and `/display?sport=chess` stays on one sport.

The 3D objects are drawn with Three.js on one shared stage (`src/components/brand/three/stage.ts`). Their physics is plain code in `src/lib/physics.ts`, runs in fixed steps and has unit tests. The objects have real measures. The football follows the match ball of the 2026 World Cup: `football-skin.ts` holds the measured outline of one lobe, one band and one seam, and the symmetry of the ball repeats them. The names and logos on the real ball are left out. The kite has the exact outline and colours of the company mark, and `flyer.ts` holds the person who flies it. Each one runs in a worker (`worker.ts`), because a browser can need seconds to prepare a model it has never seen, and the page must not wait for that. A slow computer gets fewer pixels, not fewer frames. They load after the page, only on screens of 768 px and wider, and not when the visitor asks for less motion or less data. Everyone else sees a picture of the same model.

The pictures in `src/assets/sports` are made from the models. After changing a model, run `npx tsx scripts/render-emblems.ts chrome`.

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
