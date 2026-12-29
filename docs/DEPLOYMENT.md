# Deployment

The app runs on Vercel with a MongoDB Atlas database. Any host that runs Node.js 22 and a MongoDB replica set works too. Put a proxy in front that sets the `x-real-ip` header itself, because the sign-in limit relies on it.

## 1. MongoDB Atlas

1. Create a cluster. The free tier is enough to try it. For the event day use at least a shared paid tier, which has backups.
2. Put it in the region closest to your Vercel functions. Mumbai (`ap-south-1`) and Singapore (`ap-southeast-1`) are both close to Dhaka.
3. Create a database user with **readWrite** on one database only, for example `kite-championship`. Do not use an Atlas admin.
4. Under Network Access, allow the addresses your host uses. Vercel functions have no fixed address on most plans, so this usually means `0.0.0.0/0` with a long random password. Vercel's MongoDB Atlas integration sets this up for you.
5. Copy the connection string and add the database name before the question mark.

The app creates its collections and indexes on the first request.

## 2. Vercel

1. Import the repository. Vercel recognises Next.js. No settings need to change.
2. Add `MONGODB_URI` as a secret for Production. Give Preview its own database, never the production one.
3. Set the function region to the region of the database (Settings, Functions).
4. Deploy.

`MONGODB_URI` is the only variable the app needs. `OPENROUTE_API_KEY` is optional and turns on the AI correction of CSV files. Set a spending limit for that key at OpenRouter. Both are read on the server and never reach the browser.

## 3. First super admin

Run this once on your own computer, with the production address in the terminal only:

```bash
MONGODB_URI="mongodb+srv://..." npm run admin:create
```

The command names the database and asks before it writes. There is no default account and no sign-up page.

## 4. Before the event day

- [ ] Sign in and out on the production address.
- [ ] Create the event, publish one test competition, score it on a phone, watch `/display`, then delete the competition.
- [ ] No demo data: the demo event has the address name `demo`. `npm run seed:demo` refuses a remote database by default.
- [ ] Backups are switched on in Atlas, and someone knows how to restore one.
- [ ] Every scorekeeper has their own account.

## Load

Open pages hold a connection to `/api/live/stream` and hear about a change at once. Each server needs one change stream on the database, however many people watch. A page is only rendered again after a change.

Change streams need a replica set, which every Atlas cluster is. Without one the server asks the database once a second instead.

On Vercel an open connection keeps a function running. With Fluid compute many connections share one function, and waiting uses almost no CPU time, but the memory counts while people watch. Look at the usage page after the first event. To go back to polling only, delete `src/app/api/live/stream`: pages then ask `/api/live` every two seconds by themselves, and Vercel's CDN answers most of them.

If the live endpoint fails, pages keep what they show, say that the connection is lost and keep trying.

## Recovery

| What happened            | What to do                                                                                       |
| ------------------------ | ------------------------------------------------------------------------------------------------ |
| One wrong result         | Correct or undo it in the app. The audit log holds the values before each change                 |
| A cleared draw           | The scores are in the audit log entry. Restore a backup if there are many                        |
| Damaged or lost data     | Restore an Atlas snapshot to a **new** cluster, check it, then change `MONGODB_URI` and deploy   |
| A bad release            | Vercel, Deployments, Instant Rollback. The database does not change with a release               |
| The internet is down     | Run the app on a laptop in the same network. See below                                           |
| A lost password or phone | A super admin sets a new password under Settings, Accounts. That signs the person out everywhere |

To run on a laptop without the internet, prepare it the day before (`npm install`, `npm run db` once, a build) and then:

```bash
npm run db
MONGODB_URI="mongodb://127.0.0.1:27027/kite-championship?replicaSet=kite" npm start
```

Phones and the television open `http://<address of the laptop>:3100`. Signing in works only on the laptop itself, at `http://localhost:3100`, because the sign-in cookie needs HTTPS everywhere else. The laptop starts with its own database, so restore a copy first if you want to go on where you were.

For a copy before the event: `mongodump --uri "$MONGODB_URI" --out backup`. It holds email addresses, so store it safely.

## Without transactions

Atlas and `npm run db` support transactions, and every change to a competition uses one. On a standalone MongoDB server the app falls back to a lock per competition. That prevents two changes at once, but a crash in the middle of a change could leave it half done. Use a replica set for a real event.
