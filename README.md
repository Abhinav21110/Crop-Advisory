# CropCare

CropCare is a bilingual field journal for growers. Record what changed on a visit, schedule the next check and find earlier notes in English or Hindi.

[Open CropCare](https://crop-advisory.vercel.app/) · [Try the sample dashboard](https://crop-advisory.vercel.app/preview) · [View the guest workspace](docs/screenshots/guest-laptop.png)

![CropCare sample dashboard with planned field visits, a wheat field, an open concern and sample weather](docs/screenshots/dashboard-laptop.png)

The sample dashboard uses illustrative records and weather. Changes in the preview reset on reload. The [guest workspace screenshot](docs/screenshots/guest-laptop.png) shows a locally saved winter wheat season, a follow-up due today and an observation in progress. Both captures use fictional field records.

## What you can do

- **Plan visits.** Filter follow-ups by field and due date. Reschedule a visit, repeat it or record whether a concern looks better, unchanged or worse.
- **Keep a field journal.** Save notes and photos, link concerns to visits and review previous seasons. Search by text, date or entry type and export matching records as a text-only CSV.
- **Check the forecast.** Enter coordinates or use your device location to fill a draft. Review it before saving. The three-day Open-Meteo forecast identifies cached results when a refresh fails.
- **Review wheat leaf symptoms.** The offline checklist gives possible matches or **Unsure**. Review the result before adding it to a note. It cannot diagnose disease or recommend treatment.
- **Work offline.** After offline setup completes, reopen the workspace and record visits without a connection. Pending changes sync when connectivity returns. If a record changed in two places, compare the versions before choosing one.

[Phone view](docs/screenshots/notebook-mobile.png) · [Hindi workspace](docs/screenshots/notebook-hindi.png) · [Design plan and browser checks](docs/FIELD_NOTEBOOK.md)

## Try the full workflow

Open the [workspace](https://crop-advisory.vercel.app/) and choose **Continue as guest** or sign in by email. Add a field and start a crop season. Save an observation, then use **Plan a follow-up** to schedule a return visit. Refresh the page to check the saved record.

Guest access depends on browser data. Sign in and import guest records to keep them in your account. A local save can still be waiting to sync. Before switching accounts or clearing site data, sync pending changes or export a private backup under **Sync and device storage**. A journal CSV excludes photos and serves a different purpose from the pending-record backup.

## Run locally

Use Node.js 26, npm and Docker Engine with Compose. Legacy import tooling also requires Python 3.

```bash
npm ci
npm run dev:new
```

Open [localhost:3000](http://localhost:3000). The runner prepares a local `.env`, starts Compose, generates the Prisma client, applies migrations and checks the services. Mailpit captures local sign-in emails at [localhost:58025](http://localhost:58025). Ctrl+C stops the web process. Run `npm run infra:down` to stop the containers while retaining their volumes.

## Architecture

| Area | Implementation |
| --- | --- |
| Web app and API | Next.js, React and TypeScript in `apps/web` |
| Shared contracts | Zod schemas and domain validation in `packages/domain` |
| Data | PostgreSQL and Prisma, with schema and migrations in `prisma` |
| Offline records | Dexie and IndexedDB, a service worker, queued writes and version-aware conflict resolution |
| Photos | Private Vercel Blob storage when configured, or S3-compatible RustFS locally |
| Authentication | Guest sessions, email codes through SMTP and explicit guest import |

The older Vite and Python app remains available through `npm run dev:local` for legacy workflows. Read [migration and recovery](docs/operations/MIGRATION.md) before importing SQLite records.

## Verify changes

After the first local setup, stop the web process and keep the local services running. Use a local test database for integration and browser checks.

```bash
npm run infra:up
npm run prisma:generate
npm run db:migrate
npm run infra:check
npm run check:domain
npm run check:web
npm run test:integration
npx playwright install chromium
CI=1 npm run test:e2e:web
```

`check:web` runs lint, type checking, unit tests and a production build. The Playwright command above uses that build on port 3000 and covers 320px, 390px, 768px and 1440px viewports. To inspect offline behavior manually, run `npm run start:web` after the build. Legacy checks use `npm run check` and `python3 scripts/test_read_legacy.py`.

## Deployment

The Next.js project uses `apps/web` as its Vercel root. [Its build configuration](apps/web/vercel.json) generates Prisma from the repository root before building the app. The repository-level Vite build belongs to the legacy project.

Configure PostgreSQL, an authentication secret, SMTP delivery and private media storage in the hosting environment. The media adapter selects private Vercel Blob when `BLOB_STORE_ID` is present. Apply database migrations separately to the intended database before serving schema changes. Keep local development credentials out of production.
