# Practical field workspace — release verification

Verified locally on 18 December 2026. No deployment was performed.

## Results

| Check                                                                            | Result                                                                                              |
| -------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------- |
| TypeScript (`npm run typecheck`)                                                 | Pass                                                                                                |
| ESLint (`npm run lint`)                                                          | Pass: zero errors, nine existing React Fast Refresh warnings                                        |
| Wheat checklist domain tests (`npm test`)                                        | 6 passed                                                                                            |
| Flask/SQLite tests (`.venv/bin/python -m unittest discover -s backend/tests -q`) | 23 passed                                                                                           |
| Production build (`npm run build`)                                               | Pass                                                                                                |
| Repository-base build (`npm run build:gh-pages`)                                 | Pass; packaging check only                                                                          |
| Playwright (`npm run test:e2e`)                                                  | 52 passed across 320, 390, 768, and 1440 pixels                                                     |
| Local runner (`npm run dev:local`)                                               | Started both services; health endpoint confirmed model-independent operation; stop/restart verified |
| Concurrent first-use smoke                                                       | Eight isolated clients opened fresh workspaces successfully                                         |
| Independent visual review                                                        | **Ship** for the four final desktop/mobile/checker/field-management captures                        |

The browser run uses Playwright's supported Chromium and the real local Flask persistence API. Weather outages and selected location searches are controlled for reproducibility. Separate screenshot capture used live weather when available.

## Verified workflows

- Create an actual field with a searched, explicitly confirmed location; exercise its optional management controls.
- Switch between two fields, preserve separate unfinished drafts, reload, save a visit, and keep histories separate.
- Create a follow-up, reschedule it, reload, complete it with a note, and find its completion record. API tests verify repeated completion does not duplicate that record.
- Start a new crop season, retain prior observations, filter history, archive and restore a field, and download an export.
- Save/retry when the secure-context UUID method is unavailable, as on some local-network HTTP browsers.
- Save and recover notes while weather fails; retry weather with valid zero-valued measurements and visible source/update information.
- Return all supported symptom outcomes, preserve checklist selections, focus the result for keyboard use, review/edit a leaf-concern note, and save it to the journal.
- Reject an invalid photo while retaining the note; upload valid photos, reload, and compare two visits.
- Exercise guest isolation, ownership checks, validation, observation request-ID conflicts/retries, migration/backfill, image decoding/limits/EXIF stripping, and invalid-cookie recovery.
- Use keyboard skip/result navigation and run automated WCAG A/AA checks on the guest routes, expanded field/task controls, and existing account screens. The original advisory shell is covered as a navigation smoke check.

A malformed PNG fixture exposed an unhandled image checksum exception. The server now returns a clear JSON rejection, with a regression test confirming the written note remains intact.

## UI and design review

The approved Field Studio identity remains: evergreen rail, warm surfaces, readable native controls, and restrained lime selection states. The working-field selector and **Record visit** action stay near the top. Follow-ups precede the journal; task titles have room on phones. Field and season forms expand inline. Photo controls stay collapsed until needed.

The parent inspected all four final captures. A separate GPT-6 Luna reviewer inspected the same captures and returned **Ship**, with no material screenshot usability finding. The Impeccable mechanical scan returned no findings before the final polish pass. Screenshot capture waits for result focus and settles scrolling, avoiding an earlier capture artifact where an offscreen skip link appeared in the image.

### Taste gate limitation

The automated Taste gate reported **`GATE: FAIL 7 (round 1 of 3)`** on the empty guest screen. This is not reported as a gate pass. Its open findings were `hero-screen`, `section-height`, `one-section`, two `container-edges` findings, `container`, and `text-contrast`.

The structural checks expect a marketing page with full-screen sections, `.wrap` containers, and centered edges. CropCare is an Operate-mode application with a persistent navigation rail and task forms, so those page-layout requirements do not fit this approved surface. The contrast finding requires 7:1 for supporting text; the measured pair was 5.99:1, above WCAG AA's 4.5:1 body-text threshold. The application accessibility scans passed. No broad ignore rule or gate waiver was added to conceal these findings.

The existing intentional Inter exception remains documented in `.impeccable/config.json`; it belongs to the approved design. The wheat banner remains labeled illustrative, with its original asset provenance. Screenshots have capture recipes and provenance sidecars.

## Remaining limits

- These are automated viewport and keyboard checks, not physical-device tests, farmer trials, or agronomic validation.
- The local system Chromium 151 did not advance animation frames even on a blank page. Its failed runs are not counted as product verification; the supported Playwright browser completed the final suite without forced actions.
- Nine pre-existing Fast Refresh lint warnings remain. The build emits an empty vendor-chunk warning. Neither blocks the build.
- Dependency updates removed the initially reported high/critical npm advisories. Five moderate advisories remain along Tailwind/PostCSS build-tool dependency paths. This is not a claim that all dependencies are vulnerability-free.
- Offline synchronization, server-backed accounts/recovery, reviewed translations, and grower validation remain roadmap work. Browser tab drafts are not offline synchronization; CSV export is not account recovery.
- Guest access depends on the browser cookie. The earlier browser-local account/advisory demo remains outside the main field-workspace release.
- Weather availability and accuracy depend on the external provider. A symptom possible match is not a confirmed diagnosis.
