# Crop Advisory

CropCare is a guest field journal for growers. It brings together a live local forecast, notes that stay saved after reload, and a simple wheat symptom checklist.

## Try the guest demo

1. On **Today**, choose **Open sample field** to start your own workspace.
2. Read the field check and the forecast for Ludhiana, then save an observation. Reload **Today** or reopen the field from **Fields** to find it again.
3. Choose **Check leaf symptoms** to try the five-item wheat checklist. A distinctive pattern can return a **Possible match** with a reference and a suggested next observation. Weak or mixed signs return **Unsure**. [SDSU Extension wheat rust guide](https://extension.sdstate.edu/stripe-rust-and-leaf-rust-developing-winter-wheat) · [University of California IPM powdery mildew guide](https://ipm.ucanr.edu/agriculture/small-grains/powdery-mildew/)

## Screenshots

| Desktop | Mobile |
| --- | --- |
| ![Desktop view of Today with the sample field, suggested check, and forecast](docs/screenshots/guest-desktop.jpg) | ![Mobile view of the guest field journal and observation workflow](docs/screenshots/guest-mobile.jpg) |

### Wheat symptom checker

![Mobile wheat symptom checklist showing stripe rust as a possible match, its visual clues, and a reference link](docs/screenshots/wheat-symptom-check.jpg)

## Interface design

The guest demo adapts Figma's **Simple Design System** with a desktop navigation column, a single-column phone layout, consistent outlined surfaces, and accessible form controls. The [Figma reference file](https://www.figma.com/design/Ri0bvLTBUZjXX7JcwxxakV/CropCare-UI-revamp) contains imported component references. [DESIGN.md](DESIGN.md) records the tokens, implementation boundaries, and the Figma plan limits encountered during inspection.

## Architecture

```text
React + TypeScript + Vite
        │ TanStack Query, same-origin /api
        ▼
     Flask API ─────────► Open-Meteo forecast API
        │                  live weather for Ludhiana, Punjab
        ▼
 SQLite database
 workspaces · sample fields · observations
 rows scoped to each workspace
```

Vite serves the frontend on port `8080` and proxies `/api` to Flask on port `5000`. The Flask workspace API validates requests and stores guest workspaces, one sample field, and observations in SQLite, with each record scoped to its workspace. An HTTP-only anonymous cookie identifies a workspace; a separate browser session receives a separate workspace. SQLite access is closed before the API requests weather from Open-Meteo. The weather response includes source, forecast date, and retrieval time. The UI handles weather failure independently, so the journal remains usable and weather can be retried.

The guest API exposes `GET /api/workspace`, `POST /api/workspace/sample`, `POST /api/observations`, and `GET /api/workspace/weather`. Flask also exposes `GET /health` for a startup check.

The wheat checklist runs entirely in the browser. It compares five visible symptoms against three reference patterns and returns either one possible match or **Unsure**. It needs no model or API key. Matches are observation prompts, not confirmed diagnoses. The guest workspace uses a browser cookie rather than an account, so clearing cookies loses access to its saved notes.

Weather is provided by [Open-Meteo](https://open-meteo.com/) under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). This demo uses its [non-commercial forecast API](https://open-meteo.com/en/terms).

## Run locally

Use Node.js 26 with npm and Python 3.12.

Install frontend dependencies at the repository root.

```bash
npm ci
```

Start Vite in one terminal.

```bash
npm run dev
```

In a second terminal, create the backend environment and start Flask.

```bash
python3.12 -m venv .venv
. .venv/bin/activate
python -m pip install -r backend/requirements.txt
python backend/app.py
```

Open [http://localhost:8080](http://localhost:8080). Check Flask on port `5000` from the repository root.

```bash
curl -fsS http://localhost:5000/health
```

Expect `success: true` and `model_loaded: false`. The guest demo runs with a sample field and Open-Meteo’s public endpoint.

## Verification

Run these from the repository root. The unittest command uses the virtual environment created above.

```bash
npm run lint
npm test
npm run build
.venv/bin/python -m unittest discover -s backend/tests -v
```

The [UI revamp test report](docs/design/UI_REVAMP.md) covers the current mobile and desktop browser checks, automated accessibility checks, journal persistence, disease-checker outcomes, and weather failure recovery. The [earlier guest-demo report](docs/LOCAL_QA.md) records the previous design review. The app is currently intended to run locally with both Vite and Flask.

## Project notes

Read the [project plan](docs/PROJECT_PLAN.md) for scope and design decisions. The interface uses [React](https://react.dev/), [Tailwind CSS](https://tailwindcss.com/), and [shadcn/ui](https://ui.shadcn.com/).
