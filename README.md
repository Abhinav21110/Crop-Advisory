# CropCare

A mobile-first field companion for keeping crop observations, concerns and follow-ups together. Farmers can keep a field’s history instead of relying on scattered notes and forgotten revisits.

**Local development only.** The replacement app is being introduced alongside the working legacy guest release; they use separate databases and never dual-write records.

| Application           | Address                                                 | Available now                                                                           |
| --------------------- | ------------------------------------------------------- | --------------------------------------------------------------------------------------- |
| New account workspace | [localhost:3000/account](http://localhost:3000/account) | Email-code accounts, guest access, explicit guest import, fields and server-saved notes |
| New interface preview | [localhost:3000](http://localhost:3000)                 | Labeled sample dashboard, field context and concern timeline in English/Hindi           |
| Legacy guest app      | [localhost:8080](http://localhost:8080)                 | Field/season journal, tasks, photos, weather and a small wheat symptom checklist        |

The new workspace saves to PostgreSQL. Its sample dashboard remains illustrative. Offline saving, synchronization and the complete daily field workflow have **not** been introduced into the new app. Existing SQLite records remain untouched unless an operator explicitly imports a backed-up workspace.

## Run locally

Use Node.js 26, npm, Docker Engine with Compose, and Python 3 for the SQLite import tooling:

```bash
npm ci
npm run dev:new
```

The runner preserves existing configuration, creates `.env` from `.env.example` if needed, generates a private random authentication secret, starts infrastructure, generates Prisma Client, applies migrations, checks readiness and starts Next.js on [localhost:3000](http://localhost:3000). Initial image/package downloads need internet access. Secrets and database files are ignored by Git.

Services bind only to loopback: PostgreSQL `55432`, private S3-compatible RustFS `59000`, Mailpit SMTP `51025`, and the [local mail inbox](http://localhost:58025). The example credentials are development defaults. Mailpit captures email locally; the demo does not send real email or SMS. A phone provider is not configured.

Ctrl+C stops the web process; `npm run infra:down` stops containers without deleting named volumes. A duplicate start reports an occupied port instead of silently choosing another. `npm run dev:web` starts only the UI/server and reads an existing `.env`; account features still require migrated infrastructure. For production-mode local testing, run `npm run build:web` and then `npm run start:web` after stopping the development server.

### Try the new account workflow

1. Open **Account and records** from the sample preview’s **More** screen, or visit `/account`.
2. Choose **Continue as guest**, add a field, write an observation and save it. Reload to confirm the note is still there.
3. Open **Your account → Sign in to keep your records**. Enter an email address, then read its six-digit code in Mailpit on the host computer.
4. Sign in and review the guest record count. Choose **Import guest records** explicitly; signing in alone never moves the guest records.
5. Sign out and request a fresh code in another browser to return to the same account. Codes expire after ten minutes, work once, allow at most five wrong attempts, and have a one-minute resend cooldown. Recipient and global request budgets also apply.

Guest access depends on the browser’s HTTP-only cookie. Clearing browser data can remove that access; import records into an account first. The new form preserves typed text when a request fails but does not promise to retain unsaved text after leaving or reloading. English/Hindi switches translate interface copy; farmer-written names and notes remain exactly as entered.

### Architecture

```mermaid
flowchart LR
  UI[Next.js App Router · React · strict TypeScript] --> Auth[Auth.js email-code sessions / guest cookie]
  UI --> API[Owner-checked route handlers]
  API --> Contracts[Shared Zod mutation contracts]
  API --> Services[Transactional domain repositories]
  Services --> DB[(PostgreSQL · Prisma)]
  API --> Media[Bounded same-origin media proxy]
  Media --> S3[Private RustFS · signed S3 transfers]
  Auth --> Mail[Replaceable OTP delivery · local Mailpit]
  Import[Read-only SQLite importer + backup] --> Services
```

`apps/web` contains the UI, authentication, handlers and services. `packages/domain` contains browser-safe Zod contracts. `prisma` holds versioned SQL migrations and a deterministic labeled seed. The legacy React/Flask app remains in `src` and `backend`.

Core records have UUIDs, owner IDs, versions, timestamps and deletion tombstones. Repositories validate every parent reference, serialize owner mutations, reject stale versions and protect closed seasons. Database constraints also enforce matching owners/fields and one active season per field. Raw SQL in migrations is authoritative for partial indexes and deferrable ownership constraints; review those invariants when adding migrations.

The media API accepts JPEG, PNG and WebP up to 8 MiB and 40 megapixels. It validates decoded content, resizes to a 1600px long edge and re-encodes without EXIF. Short-lived signed S3 writes stay behind an owner-checked same-origin proxy, so another tailnet device does not need direct storage access. Originals are private, and retrieval responses are not cached. The complete photo-capture workflow is a later UI increment.

| New API                                                                           | Purpose                                           |
| --------------------------------------------------------------------------------- | ------------------------------------------------- |
| `POST /api/auth/request-code`, `/verify-code`                                     | Local email-code sign-in                          |
| `POST /api/auth/guest`, `/logout`                                                 | Guest entry / session logout                      |
| `GET /api/auth/principal`                                                         | Current owner and importable guest count          |
| `POST /api/account/import`                                                        | Explicit, transactional guest-to-account transfer |
| `/api/fields`, `/api/seasons`, `/api/observations`, `/api/concerns`, `/api/tasks` | Owner-scoped collection and record CRUD           |
| `POST /api/media/upload-url`                                                      | Allocate a private five-minute upload             |
| `PUT /api/media/:id/upload`, `POST /api/media/:id/finalize`                       | Transfer and validate image content               |
| `GET /api/media/:id`                                                              | Owner-checked ready image                         |

Create payloads reject submitted owner/version/timestamp fields. Updates use `{ "expectedVersion": 1, "changes": { ... } }`; deletion requires `expectedVersion`. All browser mutations check the request origin. Season/task/concern CRUD is available at the API level; their complete farmer workflows are not presented as finished UI.

### Migration, seed and storage maintenance

```bash
npm run db:seed            # additive labeled local sample; safe to repeat
npm run media:cleanup      # clean expired unfinished uploads; retains legacy archives
npm run import:legacy -- --source SOURCE.sqlite3 --workspace LEGACY_WORKSPACE_ID --owner OWNER_UUID
```

The importer defaults to a dry run. Applying requires `--apply --backup NEW_BACKUP_PATH`; the source is always read-only. Stable import receipts prevent duplicates and preserve original JSON. Unsupported/corrupt legacy photo bytes are archived privately with a recorded key and checksum, rather than displayed. Read [migration and recovery instructions](docs/operations/MIGRATION.md) before importing real records. No existing farmer workspace was imported or removed during verification.

### Checks

Start infrastructure and apply migrations before running integration/browser checks:

```bash
npm run check:domain
npm run check:web
npm run infra:check
npm run test:integration
python3 scripts/test_read_legacy.py
npx playwright install chromium
npm run test:e2e:web
```

The new tests exercise real PostgreSQL, SMTP/Mailpit and S3-compatible storage. Browser checks cover 320/390px phones, tablet and desktop, both interface languages, accessibility, server persistence, account import, recovery and failed/offline writes. The `/api/health` liveness response is separate from infrastructure readiness.

Verified locally on 22 December 2026: **34 new production browser tests, 52 legacy browser tests, 17 database/storage/authentication integration tests, 25 unit tests and 26 Python tests passed**. Six redundant viewport runs of API/recovery cases are intentionally skipped. Strict type checks and builds pass; the legacy lint retains nine existing Fast Refresh warnings.

Automated browser emulation does not establish physical phone, outdoor or farmer usability. Fluent Hindi review and farmer trials remain outstanding. This is a local development milestone; production delivery, trusted HTTPS, proxy-level abuse controls and dependency advisory review remain release work. No deployment is configured by these changes.

### Interface

The [Osler reference by strangehelix for UI8](https://dribbble.com/shots/23822889-osler-Web-UI-AI-Telehealth-Telemedicine-Website) informs the pale surfaces, forest green, lime, rounded controls and self-hosted Nunito. Noto Sans Devanagari supports Hindi. Font/icon licenses are included; no proprietary medical artwork or claims are copied.

| Server-backed desktop workspace                                                                           | Mobile field selection                                                                                    |
| --------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------- |
| ![Osler-inspired account workspace with a saved sample observation](docs/screenshots/account-desktop.jpg) | ![Mobile account workspace with field selection and simple controls](docs/screenshots/account-mobile.jpg) |

| Mobile observation form                                                                              | Hindi observation form                                                                             |
| ---------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------- |
| ![Mobile observation form and server-saved sample note](docs/screenshots/account-journal-mobile.jpg) | ![Hindi interface with a Hindi-authored sample field and note](docs/screenshots/account-hindi.jpg) |

Screenshots are browser captures of labeled synthetic records saved and reloaded through the real API. Each has a source-commit sidecar. [Dashboard preview](docs/screenshots/foundation-desktop.jpg) · [Mobile dashboard](docs/screenshots/foundation-mobile.jpg).

### Tailscale access

Keep `npm run dev:new` running and start:

```bash
npm run dev:tailnet:web
```

Open the printed tailnet-only HTTP address on another connected device. Account endpoints and media use the same origin. The host’s local Mailpit inbox supplies the sign-in code. Neither command publishes a site or enables Funnel. Current HTTP access supports basic browsing and server saves; HTTPS-dependent service workers, camera and microphone are not claimed working. The legacy forwarder remains `npm run dev:tailnet` on port 8080.

## Working legacy guest app

- **Manage real fields:** add, edit, archive, and restore fields. Search for a town, confirm its location, or enter a location manually. Area, sowing date, and crop stage are optional.
- **Keep crop history:** start a new crop season without losing earlier visits; filter the journal by season and visit type.
- **Record visits:** save general observations, irrigation notes, leaf concerns, and other farm work. Unsaved text stays in the current tab, separately for each field.
- **Plan follow-ups:** set a due date, see overdue/today/upcoming work, reschedule, or complete a task. An optional completion note becomes a linked journal entry.
- **Read field-specific weather:** Open-Meteo forecasts use the selected field's confirmed coordinates and timezone. Source, retrieval time, and forecast date are visible. A failed forecast does not block the journal.
- **Keep visit photos:** add one JPEG, PNG, or WebP after saving a note, with a description. Compare two dated photos. A failed upload leaves the written visit intact.
- **Check wheat symptoms:** a small, transparent checklist returns a possible match or **Unsure**. Review and save the result as a leaf-concern entry. It does not diagnose a disease or recommend treatment.
- **Export records:** download observations and tasks as CSV for a field or the whole workspace through the API.

## Run the legacy guest app

Use Node.js 26 and Python 3.12. From the repository root:

```bash
npm ci
python3.12 -m venv .venv
.venv/bin/python -m pip install -r backend/requirements.txt
npm run dev:local
```

Open [localhost:8080](http://localhost:8080). The single command starts Vite and Flask, checks for occupied ports, and stops both with Ctrl+C. On Windows, create the environment with `py -3.12 -m venv .venv` and install dependencies with `.venv\Scripts\python -m pip install -r backend/requirements.txt`.

To run services separately:

```bash
# Terminal 1
npm run dev
# Terminal 2
.venv/bin/python backend/app.py
```

Flask's [health endpoint](http://localhost:5000/health) returns `success: true`. `model_loaded: false` is expected for the field workspace.

### Open from other Tailscale devices

Keep `npm run dev:local` running, then start a second terminal:

```bash
npm run dev:tailnet
```

The command prints this computer’s Tailscale URL. Open it on another device connected to your tailnet. The forwarder binds only to the Tailscale IPv4 address and passes the frontend, API, and development WebSocket to the localhost server. It needs no administrator privileges or public Funnel configuration. Keep both commands and this computer running; Ctrl+C in the second terminal stops tailnet access.

Each browser/device has its own guest workspace. Tailnet access does not add account synchronization.

### A five-minute walkthrough

1. Choose **Open sample field**, or **Add your first field**. In **Fields**, add a second field with a confirmed location.
2. Choose a working field on **Today**, save an observation, and reload. Switch fields to see their separate histories.
3. Add a follow-up. Use **Manage** to reschedule or complete it with a note; find the note in the journal.
4. Expand **Add a visit photo** under a saved entry. Upload a photo under 2 MB and 12 megapixels with a description. Two photo visits enable comparison.
5. For wheat, open **Check leaf symptoms**, review a possible match or Unsure, and save it to the journal. Export records before clearing browser cookies.

## Screenshots

| Desktop workspace                                                                                | Mobile workspace                                                                                          |
| ------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------- |
| ![Desktop field workspace with follow-ups and visit journal](docs/screenshots/guest-desktop.jpg) | ![Mobile field workspace with working field selection and next visits](docs/screenshots/guest-mobile.jpg) |

![Wheat symptom checklist with a reviewed journal note](docs/screenshots/wheat-symptom-check.jpg)

## Legacy architecture

```mermaid
flowchart LR
  UI[React + TypeScript] -->|same-origin API| API[Flask]
  UI --> Draft[Per-field tab drafts]
  API --> DB[(SQLite)]
  API --> Weather[Open-Meteo forecast]
  API --> Location[Open-Meteo location search]
  DB --> Records[Workspace → Fields → Seasons → Visits + Tasks]
  DB --> Photos[Validated private photo blobs]
```

Vite proxies `/api` to Flask during development. TanStack Query scopes workspace and weather data to the selected field. The browser route carries its field ID, so reloads and return links preserve context. Field management, follow-ups, weather, visit editing, and photo history are separate components under `src/components/fields`; typed API contracts live in `src/services/fieldWorkspace.ts`.

An opaque HTTP-only cookie identifies a guest workspace. Every field, observation, task, and photo operation checks workspace ownership on the server. SQLite migration version 1 preserves old sample fields and links existing notes to their original field and season. Idempotent observation request IDs prevent duplicate retry writes; task completion and its journal record are committed together. The database stays separate from external weather requests.

Photo uploads are checked by decoding the image, bounded by file size and pixel count, resized, and re-encoded without EXIF metadata. Photo retrieval is private and not cached. For this local single-instance project, bounded image blobs live in SQLite alongside their metadata; a hosted release would make its storage and backup decisions separately.

### Main API

| Route                                         | Purpose                                                |
| --------------------------------------------- | ------------------------------------------------------ |
| `GET /api/workspace?fieldId=…`                | Fields and selected field's visits, tasks, and seasons |
| `POST /api/workspace/sample`                  | Open/reuse a sample guest workspace                    |
| `POST /api/fields`, `PATCH /api/fields/:id`   | Add/edit/archive/restore fields                        |
| `POST /api/fields/:id/seasons`                | Start a crop season                                    |
| `GET /api/locations?q=…`                      | Search locations                                       |
| `GET /api/workspace/weather?fieldId=…`        | Selected field's forecast                              |
| `POST /api/observations`                      | Save a typed visit with optional retry ID              |
| `POST /api/tasks`, `PATCH /api/tasks/:id`     | Schedule, reschedule, and complete follow-ups          |
| `POST/GET/DELETE /api/observations/:id/photo` | Private visit photo                                    |
| `GET /api/fields/:id/photos`                  | Dated photo history                                    |
| `GET /api/workspace/export?fieldId=…`         | Download CSV records                                   |

## Legacy quality checks

```bash
npm run check
npm run build:gh-pages
.venv/bin/python -m unittest discover -s backend/tests -v
npx playwright install chromium
npm run test:e2e
```

`npm run check` runs TypeScript, lint, domain tests, and the production build. Playwright starts both local services if needed and exercises the real Flask persistence layer at 320, 390, 768, and 1440 pixels. Use the browser installed by Playwright for reproducible results. `PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH` is available for a compatible system browser, but the local Chromium 151 build stalled animation frames during this verification.

Coverage includes migration, ownership, validation, duplicate retries, field separation, season history, task completion, weather outages, draft recovery, symptom results, photos, keyboard navigation, and automated accessibility. [Release verification](docs/USEFUL_RELEASE_QA.md) records the actual results and limits. GitHub Actions runs the checks; deployment workflows remain manual.

## Product and design decisions

The existing guest UI retains its [Positivus reference](https://www.figma.com/community/file/1230604708032389430/positivus-landing-page-design). The new foundation above adopts Osler. Keeping these apps separate lets the replacement progress while the journal remains usable.

The wheat checklist cites [SDSU Extension](https://extension.sdstate.edu/stripe-rust-and-leaf-rust-developing-winter-wheat) and [UC IPM](https://ipm.ucanr.edu/agriculture/small-grains/powdery-mildew/). Weather and location search come from [Open-Meteo](https://open-meteo.com/); weather attribution is displayed in the interface.

[Project case study and resume wording](docs/PORTFOLIO.md) describe the engineering without invented impact claims. The screenshot records are illustrative sample-workspace entries captured by `scripts/capture-demo.mjs`.

## Honest boundaries

This is a local guest workspace, not a production farm service. Keep its cookie to retain access; clearing cookies loses access to the guest records. Export is a readable backup, not an account-recovery or re-import feature. A manually entered location without coordinates has no forecast. Browser text drafts are not an offline sync queue.

Server-backed accounts/recovery, offline synchronization, reviewed local-language support, and grower field trials remain future work. The account/advisory area is an earlier browser-local demo and is separate from the verified field workflow. Forecasts and symptom matches are context for observation, not agronomic instructions. Automated viewport/accessibility tests do not establish physical-device usability or farmer validation. No impact figures or model-accuracy claims are invented.
