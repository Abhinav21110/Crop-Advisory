# Crop Advisory project plan

Build a field dashboard that answers a grower's question, “What should I check on my field today?” The grower opens a saved field, sees its crop stage and forecast, understands one suggested check, and records an observation. A portfolio reviewer should be able to try that full workflow on a phone in under two minutes.

## Product direction

| Direction             | Value                                                                               | Tradeoff                                                                 |
| --------------------- | ----------------------------------------------------------------------------------- | ------------------------------------------------------------------------ |
| Daily field dashboard | Connects field conditions to a suggested check and keeps a history of observations. | Gives the existing weather, soil, and advisory screens a shared purpose. |
| Season planner        | Helps growers compare crops before planting.                                        | Needs trustworthy suitability criteria and supporting data.              |
| Market price tracker  | Helps growers compare nearby markets.                                               | Depends on reliable, current local prices.                               |

The daily field dashboard is the first release. It demonstrates responsive UI, server-side validation, API design, persistence, and handling an external-service failure in one complete workflow.

## First release

- Open an editable sample workspace without signup, or add a field with a name, location, crop, and crop stage.
- Show one suggested check on the Today screen, its reason, and the inputs behind it. For example, “Review tomorrow’s forecast before scheduling watering” can link to the forecast time and source.
- Record an observation or mark a check complete. Keep a dated history on each field so the grower can pick up later.
- Keep navigation to **Today** and **Fields**. Put weather and soil context alongside the decisions they inform.
- Design for farmers on phones. Use plain language, visible units, readable text in bright conditions, comfortably sized touch targets, and a single clear primary action per screen. Verify keyboard use and make weather errors understandable. Use the Design Taste Frontend skill for visual design and revamp work, and inspect the result in a real mobile browser viewport.

### Small follow-up — disease identifier

The sample wheat field has a five-item checklist for visible leaf signs. A single distinctive pattern can suggest powdery mildew, stripe rust, or leaf rust, with the reason, a follow-up observation, and a reference link. The checklist returns **Unsure** for empty, general, or mixed signs. Matching runs locally in the browser.

Crop comparison, model-backed predictions, chat, and marketplace work can be revisited separately after the core workflow ships.

## Architecture

| Layer                   | Decision                                                                                                                                                                 |
| ----------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Web app                 | Reuse React, TypeScript, and Vite. Give field details, suggested checks, and the journal clear loading, empty, and error states.                                         |
| API                     | Reuse Flask for field records, observations, weather, and suggested checks. Use a same-origin `/api` path in the intended deployment.                                    |
| Persistence             | Use SQLite on one backend instance with persistent storage. Store workspaces, fields, and observations. An anonymous session isolates each visitor's data.               |
| Weather and suggestions | Keep provider credentials server-side. Label sample scenarios and timestamp live weather. Use a small set of documented rules and show which inputs informed each check. |

## Phases

### 1. Stabilize the foundation

- [x] Repair the production bundle and verify the root and GitHub Pages builds. Verify a lazy-loaded route in a real browser.
- [x] Clear ESLint failures without disabling checks. Keep the fixes limited to lint and setup concerns.
- [x] Document frontend and Flask startup from the repository root using reproducible installs. Verify frontend startup and Flask health without any private keys or model files.
- [x] Add pull request and main-branch CI for lint, production build, and a model-free Flask health smoke check.

### 2. Ship the sample field workflow

- [x] Open a sample field without signing in and see the suggested check and sample forecast that explains it.
- [x] Save an observation to the journal and find it after a browser reload.
- [x] Open a separate guest workspace in a second browser session and verify that it cannot see the first workspace's observation.

### 3. Add live weather

- [x] Show live weather for the sample field's area, with the source, local retrieval time, and forecast date.
- [x] Show a retryable weather status for provider failure or missing field location.
- [x] Verify in a mobile browser that an observation saves and remains in the journal after reload while weather is unavailable.

### 4. Polish the portfolio demo

- [x] Polish the guest flow at phone and desktop widths, with visible keyboard focus and predictable navigation.
- [x] Verify opening the sample field, saving an observation, and finding it after reload on mobile and desktop.
- [x] Document local setup and architecture and add real screenshots to the README.

The portfolio release runs locally. Public hosting can be revisited separately.

## Release check

A first-time visitor on a phone can open the demo, explain why a check was suggested, save an observation, and find it after reloading.

## Next release

The proposed [useful field companion roadmap](NEXT_FEATURES.md) extends the completed guest demo with actual fields, crop seasons, follow-up tasks, structured visits, photo history, and reliable offline use. Start with real fields and follow-ups; future phases need separate implementation and validation.

## Practical field workspace delivered

The local release now includes phases 5–7 from [the practical roadmap](NEXT_FEATURES.md): actual fields and seasons, structured visit history, dated follow-ups, field-specific weather, optional private photos and comparison, reviewed symptom notes, and CSV export. See [release verification](USEFUL_RELEASE_QA.md) and [the project case study](PORTFOLIO.md). Offline synchronization, recoverable server accounts, reviewed translations, and grower trials remain future work. Deployment remains out of scope.
