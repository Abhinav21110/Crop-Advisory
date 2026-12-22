# CropCare

A mobile-first crop-care planner for keeping field visits, observations, concerns and follow-ups together. The main page opens your field workspace; `/preview` is an optional sample walkthrough. Guest records are stored on the device and sync to PostgreSQL when online.

## Run locally

Use Node.js 26, npm, Docker Engine with Compose and Python 3 for legacy import tooling.

```bash
npm ci
npm run dev:new
```

Open [localhost:3000](http://localhost:3000) for the planner or [localhost:3000/preview](http://localhost:3000/preview) for the sample walkthrough.

The runner prepares local configuration, starts infrastructure and applies migrations. Mailpit captures sign-in codes at [localhost:58025](http://localhost:58025). Stop the web process with Ctrl+C and use `npm run infra:down` to stop containers while retaining volumes.

## Field workflow

1. Start a guest workspace, add a field and start a crop season. Guest records belong to this browser and can be lost if its data is cleared.
2. Record visits with notes or photos; queued changes can be saved and reopened offline, then synced when online.
3. Track a concern from a visit, update its status, and schedule or complete follow-ups.
4. Add confirmed field coordinates for a three-day forecast. Use the wheat symptom checklist to record a possible match or uncertainty.

Email sign-in and account import depend on configured mail delivery; local Mailpit captures development sign-in codes. Wait for **Synced** before switching accounts. Pending records can be exported for safekeeping.

## Weather and wheat checklist

Save confirmed coordinates and a time zone in **Field location** to see a three-day Open-Meteo forecast. Cached forecasts show their age when a request fails.

The offline **Check wheat leaf symptoms** checklist shows possible matches or **Unsure**. Review the result before adding it to an observation. It does not provide a diagnosis or treatment recommendation.

## Architecture

- `apps/web` contains the Next.js workspace, authentication and API routes.
- `packages/domain` contains shared validation contracts.
- `prisma` contains PostgreSQL migrations and the local seed.
- Dexie stores owner-scoped records and pending changes on the device. Sync uses version checks and explicit conflict choices.
- Photos are private in Vercel Blob on the hosted app and in S3-compatible RustFS locally. Mailpit captures local sign-in emails.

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

## Deployment and legacy records

The [Vercel project](https://crop-advisory.vercel.app/) builds Next.js from `apps/web` with access to the monorepo root. It needs a migrated PostgreSQL database, a connected private Blob store, `AUTH_SECRET`, and SMTP credentials with a verified sender. The local defaults in `.env.example` are for development. [Vercel monorepo setup](https://vercel.com/docs/monorepos)

The legacy app can run locally with `npm run dev:local` after installing its Python dependencies. See [migration and recovery](docs/operations/MIGRATION.md) before importing SQLite records.
