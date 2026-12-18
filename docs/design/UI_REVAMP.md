# UI revamp review

Historical review of the preceding design. See [Field Studio verification](FIELD_STUDIO_QA.md) for the current release.

## Design source

Figma plugin library discovery returned Material 3 and Simple Design System alongside platform-specific kits. Simple Design System was selected for its restrained web components. Button, Textarea Field, Checkbox Field, and Card were imported into the [reference file](https://www.figma.com/design/Ri0bvLTBUZjXX7JcwxxakV/CropCare-UI-revamp).

The Figma Starter-plan tool limit blocked Textarea Field design context and prototype reads. Button, Checkbox Field, and Card contexts and screenshots were available. The implementation adapts this component language to CropCare's real content and existing React primitives. It does not reproduce a complete third-party dashboard template. See [DESIGN.md](../../DESIGN.md) for the design contract.

## Changes

- Desktop navigation column and a neutral workspace with white surfaces.
- Phone header with two labeled, comfortably sized navigation options.
- Shared Button, Textarea, and Card primitives with scoped guest styles.
- Consistent typography, radii, borders, spacing, focus states, and disabled controls.
- Separate suggested-check, weather, observation, and journal surfaces.
- Clearly selected symptom rows, a bounded checklist, and a separate result surface.
- Refreshed screenshots in the README.

Visual review corrected weather value alignment so different label lengths do not offset the readings. The narrow desktop symptom form and sparse Fields view intentionally reflect the small workflow and one-field dataset. Mobile uses vertical scrolling to keep controls and text comfortable.

## Verification

Chromium 151 with Playwright Core tested fresh browser contexts at **320px, 390px, 768px, and 1440px**. These are viewport tests rather than physical-device tests. Actual local Flask and SQLite handled workspace creation, observation saves, and reloads.

| Check | Result |
| --- | --- |
| Open sample field and save a journal observation | Passed at all four widths |
| Reload and find the saved note | Passed at all four widths |
| Navigate to Fields and reopen North field | Passed at all four widths |
| Show actual live weather location, source, and timestamp | Passed at all four widths |
| Save and reload notes during simulated weather 503 | Passed at all four widths |
| Retry weather using a controlled response with zero values | Passed at all four widths |
| All three possible disease matches | Passed at all four widths |
| Empty, general-only, and conflicting selections return Unsure | Passed at all four widths |
| Clear results after a selection change | Passed at all four widths |
| Skip link, Space checkbox toggle, Enter submission, result focus | Passed at all four widths |
| Symptom row targets at least 58px; no horizontal overflow | Passed at all four widths |
| Uncaught browser JavaScript errors | None in the workflow checks |
| Axe WCAG A/AA and WCAG 2.1 AA checks on Today, Fields, and a symptom result | Zero violations at 390px and 1440px |
| Frontend symptom unit tests | 6 passed |
| Backend workspace and weather tests | 10 passed |
| Production build and GitHub Pages build | Passed; neither deploys the app |
| ESLint | Passed with 10 existing shared/legacy warnings |

Automated accessibility checks are a useful baseline rather than a complete accessibility certification. Weather failure/recovery tests intercepted only the weather endpoint; persistence used real local storage. The build continues to report the existing outdated Browserslist dataset warning.

## Scope and remaining limits

This review covers the guest release: Today, Fields, sample opening, the journal, and the wheat checklist. The API, matching rules, and guest-session persistence remain intact. Legacy account/advisory screens retain their existing presentation. The running app remains local, and deployment workflows require manual invocation.
