# CropCare

A mobile-first field companion for recording crop observations, tracking concerns and planning follow-ups. The current workspace saves records on the device and syncs them to PostgreSQL.

## Run locally

Use Node.js 26, npm, Docker Engine with Compose and Python 3 for legacy import tooling.

```bash
npm ci
npm run dev:new
```

Open [localhost:3000](http://localhost:3000) for the sample dashboard or [localhost:3000/account](http://localhost:3000/account) for the workspace.

The runner prepares local configuration, starts infrastructure and applies migrations. Mailpit captures sign-in codes at [localhost:58025](http://localhost:58025). Stop the web process with Ctrl+C and use `npm run infra:down` to stop containers while retaining volumes.

## Field workflow

1. Choose **Continue as guest**, add a field and start a crop season.
2. Save a note or photo with **Add observation**. Once the app shell is ready, observations can be saved and reopened offline.
3. Track a concern from a saved visit, then record status changes and check-ups.
4. Schedule follow-ups, reschedule them or complete a check-up. Recurring work creates the next occurrence after sync.
5. Sign in with an email code to keep records in an account. Import guest records explicitly from **Your account**.

Guest access depends on the browser cookie. Clearing browser data can remove access to guest records. Wait for **Synced** before switching accounts. Pending records can be exported for safekeeping.

## Weather and wheat checklist

Save confirmed coordinates and a time zone in **Field location** to see a three-day Open-Meteo forecast. Cached forecasts show their age when a request fails.

The offline **Check wheat leaf symptoms** checklist shows possible matches or **Unsure**. Review the result before adding it to an observation. It does not provide a diagnosis or treatment recommendation.

## Architecture

- `apps/web` contains the Next.js workspace, authentication and API routes.
- `packages/domain` contains shared validation contracts.
- `prisma` contains PostgreSQL migrations and the local seed.
- Dexie stores owner-scoped records and pending changes on the device. Sync uses version checks and explicit conflict choices.
- Private photo storage uses an S3-compatible service. The local stack provides RustFS and Mailpit.

## Checks

With infrastructure running and migrations applied, run the app checks and browser tests.

```bash
npm run check:domain
npm run check:web
npm run infra:check
npm run test:integration
python3 scripts/test_read_legacy.py
npx playwright install chromium
npm run test:e2e:web
```

For production-mode local offline testing, stop the development server, then run `npm run build:web` and `npm run start:web`.

## Public status and legacy records

[Crop-advisory.vercel.app](https://crop-advisory.vercel.app/) still serves the legacy interface. Its `/account` and field API routes return 404.

For the current app, set the Vercel Root Directory to `apps/web` and include files outside that directory. The app's Vercel build generates Prisma Client before building Next.js. Provision PostgreSQL, apply the migrations, and configure private S3-compatible storage, authentication and SMTP before promoting a preview. Test photo uploads against your function size limit. [Vercel monorepo setup](https://vercel.com/docs/monorepos) · [Function limits](https://vercel.com/docs/functions/limitations)

The legacy app can run locally with `npm run dev:local` after installing its Python dependencies. See [migration and recovery](docs/operations/MIGRATION.md) before importing SQLite records.
