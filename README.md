# CropCare

A mobile-first field companion for keeping crop observations, concerns and follow-ups together.

**Local development only — no public deployment.** The repository currently contains two separate applications:

| Application            | Address                                 | What works now                                                                                           |
| ---------------------- | --------------------------------------- | -------------------------------------------------------------------------------------------------------- |
| New Next.js foundation | [localhost:3000](http://localhost:3000) | Responsive English/Hindi preview, sample field selection, concern timeline and temporary writing preview |
| Existing guest app     | [localhost:8080](http://localhost:8080) | Persistent field records, seasons, journal, tasks, photos, weather and a small wheat symptom checklist   |

The new interface uses **illustrative sample data**. It does not save observations, authenticate users, fetch live weather or synchronize offline. The working guest app and its SQLite records remain intact during migration.

## Run the new foundation

Use Node.js 26, npm and Docker Engine with Compose:

```bash
npm ci
npm run dev:new
```

This creates `.env` from the development-only `.env.example` if missing, starts the local services, generates Prisma Client, applies the foundation migration, checks real service readiness and starts Next.js on [localhost:3000](http://localhost:3000). Existing environment files are preserved. Initial container downloads need internet access.

The loopback-only services are PostgreSQL on `55432`, S3-compatible RustFS storage on `59000`, and Mailpit SMTP on `51025` (inbox [localhost:58025](http://localhost:58025)). Development credentials are in `.env.example`; these defaults are for local use. The foundation migration only creates an infrastructure check table. Account and farm-data tables are not implemented yet.

Ctrl+C stops the web process. Stop the infrastructure separately with `npm run infra:down`; named volumes are retained. If port 3000 is occupied, the runner explains how to stop or use the existing preview.

To explore the interface without starting infrastructure:

```bash
npm run dev:web
```

### Check the new stack

```bash
npm run check:domain       # strict shared contracts + Vitest
npm run check:web          # ESLint, Next type generation, strict TS, Vitest, production build
npm run infra:check        # migrated Postgres query + storage/mail HTTP readiness
npx playwright install chromium
npm run test:e2e:web       # English/Hindi, keyboard, accessibility and four viewport sizes
```

`infra:check` requires the services and migration started by `dev:new`. The browser suite tests the preview's actual limits: temporary notes clear on reload and never create API writes. The API liveness route is `/api/health`; it does not claim database readiness or live farm features.

Verified locally on 22 December 2026: **20 foundation browser checks, 52 legacy guest browser checks, 24 backend tests and 18 unit tests** passed. Both applications build; the new workspace passes strict TypeScript and ESLint. Legacy lint retains nine existing Fast Refresh warnings. PostgreSQL migration, object-storage readiness, mail readiness, clean dependency installation and runner shutdown were checked too. Viewport/accessibility automation is not a substitute for outdoor phone testing, farmer trials or fluent Hindi review.

### New architecture

```mermaid
flowchart LR
  Web[Next.js App Router · React · strict TypeScript] --> Messages[English / Hindi resources]
  Workspace[npm workspaces] --> Web
  Workspace --> Domain[Shared Zod contracts · tested foundation]
  Prisma[Prisma schema + migration] --> Postgres[(Local PostgreSQL)]
  Runner[Local development runner] --> Web
  Runner --> Prisma
  Runner --> Storage[Private S3-compatible RustFS]
  Runner --> Mail[Development mail inbox]
```

`apps/web` holds the replacement app and accessible UI; `packages/domain` holds browser-safe record contracts; `prisma` holds database configuration and versioned migrations. The existing `src` and `backend` application remains separate. Local-first synchronization, server-backed accounts and application media services are future work, not hidden behind sample results.

### New interface

The [Osler reference by strangehelix for UI8](https://dribbble.com/shots/23822889-osler-Web-UI-AI-Telehealth-Telemedicine-Website) informs the soft surfaces, deep green, lime accents, rounded controls and locally served Nunito typography. Noto Sans Devanagari supports Hindi. Font files and their licenses come from the installed Fontsource packages and are bundled locally. This is an adaptation for field work; no proprietary medical artwork or claims are copied, and exact template parity is not claimed.

| Desktop foundation                                                                                             | Mobile foundation                                                                                                            |
| -------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| ![CropCare foundation with sample visits, concern and selected field](docs/screenshots/foundation-desktop.jpg) | ![CropCare mobile foundation with a large observation action and labeled navigation](docs/screenshots/foundation-mobile.jpg) |

[Hindi mobile preview](docs/screenshots/foundation-hindi.jpg)

### Access over Tailscale

With the new local app running:

```bash
npm run dev:tailnet:web
```

Open the printed tailnet-only HTTP address on another connected device. The existing `npm run dev:tailnet` still forwards the legacy app on port 8080. Neither command opens a public tunnel. The current HTTP forwarder is for browsing; it does not establish the secure context needed for future service workers, camera or microphone features. Those require a trusted HTTPS setup.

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
