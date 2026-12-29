# Kite Championship

Runs a one-day company championship: registration, draws, schedules, live scores, standings and winners for FIFA, chess, Need for Speed, darts and table tennis. Spectators follow it on their phones or on a television without an account. Organisers run it from an admin area.

Built with Next.js 16, React 19, TypeScript, Tailwind CSS 4 and MongoDB.

## Start on your computer

You need Node.js 22 or newer. You do not need to install MongoDB.

```bash
npm install
npm run db            # keep this running in its own terminal
npm run seed:demo     # optional: an event with invented people and live matches
npm run admin:create  # your own super admin account
npm run dev           # http://localhost:3100
```

`npm run db` downloads MongoDB the first time and keeps its data in `.data/`.

Then open:

| Address    | What it is                  |
| ---------- | --------------------------- |
| `/`        | Public scoreboard           |
| `/admin`   | Admin area and score desk   |
| `/display` | Full-screen television view |

## Continue on another computer

```bash
git clone https://github.com/Farzine/kgs-sports-scoreboard.git
cd kgs-sports-scoreboard
git switch kite-championship
npm ci
npx playwright install chromium-headless-shell   # only for the browser tests
```

Then start it as above. Without a `.env.local` everything uses the local database, which is the safe choice for development.

These things are not in the repository:

| What           | How to get it                                                                                       |
| -------------- | --------------------------------------------------------------------------------------------------- |
| `.env.local`   | Only needed to work on Atlas. Create it from `.env.example` and get the address from Atlas          |
| OpenRouter key | Optional, for the AI correction of CSV files. Set `OPENROUTE_API_KEY` in `.env.local`               |
| Local database | `npm run seed:demo` and `npm run admin:create` make a new one. Data in Atlas is the same everywhere |
| `old_version/` | Only a reference. Copy the folder by hand if you want it                                            |

With Claude Code, open the folder, trust it and accept the plugins and the Playwright server it suggests. `CLAUDE.md`, `CONTEXT.md` and `.claude/` carry the rules, the current state, and the project's skills and reviewers, whichever account you use. A good first message is: "Read CONTEXT.md and continue with …".

Before you switch computers, commit and push. Before you start on the other one, run `git pull`.

## Which database am I using?

`MONGODB_URI` decides. The first one found wins:

1. a variable set in the terminal
2. `.env.local` (yours, never committed)
3. `.env.development` (committed, points to `npm run db`)

`npm run build` does not need a database. `npm start` reads `.env.local` but not `.env.development`.

If `.env.local` holds your Atlas address, then `npm run dev`, `npm run admin:create` and `npm run seed:demo` all work on Atlas. `admin:create` names the database and asks before it writes. `seed:demo` refuses a remote database unless you add `-- --allow-remote`.

To work on the local database for one command:

```bash
MONGODB_URI="mongodb://127.0.0.1:27027/kite-championship?replicaSet=kite" npm run dev
```

## Commands

| Command                | What it does                                                   |
| ---------------------- | -------------------------------------------------------------- |
| `npm run dev`          | Development server on port 3100                                |
| `npm run build`        | Production build                                               |
| `npm start`            | Serves the production build on port 3100                       |
| `npm run db`           | Local MongoDB                                                  |
| `npm run admin:create` | Creates a super admin                                          |
| `npm run seed:demo`    | Creates or replaces the demo event. Other events are untouched |
| `npm run check`        | Types, lint, unit tests and integration tests                  |
| `npm run test:e2e`     | Builds, then runs the browser tests                            |

## Documentation

- [Admin guide](docs/ADMIN_GUIDE.md): running an event, step by step
- [Scoring rules](docs/SPORTS_SCORING_RULES.md): how every sport is counted
- [Deployment](docs/DEPLOYMENT.md): Vercel and MongoDB Atlas
- [Architecture](docs/ARCHITECTURE.md) and [database](docs/DATABASE_SCHEMA.md)
- [Testing](docs/TESTING.md)
- [Current state](CONTEXT.md)

`old_version/` is the previous app. It is kept as a reference on this computer only and is not part of the build or the repository.
