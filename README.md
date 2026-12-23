# CropCare

CropCare is a field journal for recording visits, observations, concerns and follow-ups in English and Hindi. Start a workspace at `/` or explore the separate sample at `/preview`.

![CropCare workspace showing follow-ups and a wheat season](docs/screenshots/notebook-workspace.png)

[Phone view](docs/screenshots/notebook-mobile.png) · [Hindi workspace](docs/screenshots/notebook-hindi.png) · [Design plan and browser checks](docs/FIELD_NOTEBOOK.md)

## Start locally

Requirements: Node.js 26, npm, Docker Engine with Compose, and Python 3 for legacy import tooling.

```bash
npm ci
npm run dev:new
```

Open [localhost:3000](http://localhost:3000). The runner creates local configuration from `.env.example`, starts the local services, applies database migrations and starts the Next.js workspace. Local sign-in emails are captured by Mailpit at [localhost:58025](http://localhost:58025). Press Ctrl+C to stop the web process; `npm run infra:down` stops containers and retains their volumes.

## Field workflow

Start as a guest or sign in by email. Add a field and crop season, record a visit with notes or a photo, then track concerns and follow-ups. Guest data stays associated with that browser until it is imported into an account. When signing in, use the offered guest import to move those records into the account.

Records are saved in browser storage and can be reopened offline after the workspace has loaded once. Changes sync when the connection returns; if a record changed in two places, review the conflict and choose which version to keep. Browser data can be removed when site data is cleared, and pending changes have not reached the server yet. Export pending records from the account panel before switching accounts or clearing browser data. Photos and sync require connectivity.

Filter follow-ups by due date and field. Search journal notes, narrow them by entry type or date, and download matching entries as CSV. The CSV contains text records only. Keep the file private.

Enter coordinates manually or grant location permission to fill a draft. Review the coordinates before saving. The field location uses confirmed coordinates and time zone for a three-day Open-Meteo forecast. A cached forecast can be shown when a request fails. The offline wheat leaf checklist reports possible matches or **Unsure**; review it before adding it to an observation. It is not a diagnosis or treatment recommendation.

## Project map

- `apps/web` is the Next.js workspace, account flows and API.
- `packages/domain` holds shared validation and data contracts.
- `prisma` contains the database schema, migrations and local seed.
- The browser uses Dexie for owner-scoped records and queued changes. Sync checks versions and offers conflict choices.
- Hosted photos use private Vercel Blob storage; local development uses S3-compatible RustFS. Mailpit captures local sign-in messages.
- The older Vite and Python app remains available separately through `npm run dev:local` for legacy records and recovery workflows.

## Checks

The CI workflow runs checks for the legacy frontend and Python backend, then separately prepares local infrastructure and checks the Next.js foundation, domain package, integration flows and bilingual browser workflow. To run the Next.js checks locally, prepare `.env` from `.env.example`, start infrastructure and generate the Prisma client first:

```bash
npm run infra:up
npm run prisma:generate
npm run check:domain
npm run check:web
npm run infra:check
npm run test:integration
python3 scripts/test_read_legacy.py
npx playwright install chromium
npm run test:e2e:web
```

For production-mode offline checks, stop the development server, then run `npm run build:web` and `npm run start:web`.

See [migration and recovery](docs/operations/MIGRATION.md) before importing SQLite records with the legacy tooling.
