# Field Studio verification

## Delivered design

The user approved [concept A, Field Studio](field-studio-approved.jpg). Its evergreen rail, illustrative wheat banner, warm canvas, lime task surface, and two-column desktop work area now govern the guest screens. Login, signup, and the advisory shell share the same visual family. The previous auto-hiding floating navigation has been replaced by a persistent desktop rail and an expandable phone menu.

The generated wheat image is decorative, with provenance beside the asset. Live weather and all form controls remain real UI. Example weather from the concept image is not used as a fallback.

## UX changes verified

- On phones, the observation form follows the suggested check in both DOM and visual order. Optional weather and disease tools no longer separate those tasks.
- Record what you find moves keyboard focus and the viewport to the observation editor.
- Per-field drafts survive navigation and reload within the current tab. They remain distinct from server-saved notes.
- Failed saves retain the draft and support retry. Typing a new draft during an in-flight save does not erase it when the older request succeeds.
- Beginning a new note clears an old saved message, avoiding a false indication that the new text is already saved.
- The wheat checklist retains selections within the tab, clears outdated results after edits, focuses result headings, and provides a direct return to the journal.
- More tools explains the account boundary. Login and signup provide a visible return to the guest journal.
- Language selection uses a native select for touch and keyboard access. Password visibility controls are named, and Farm Size has an associated label.

## Repeatable browser suite

`tests/browser/guest.spec.ts` and `playwright.config.ts` provide browser regression checks at 320px, 390px, 768px, and 1440px. Each project has six scenarios covering persistence/drafts, failed and concurrent saves, symptom outcomes, weather failure/recovery, guest isolation/accessibility, and account/advisory return paths.

Run `npm run test:e2e` after installing Playwright Chromium and the documented Flask environment. On this Linux machine, the suite uses `PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH=/usr/bin/chromium`. The suite starts local servers or reuses existing ones. CI installs its browser and runs the same checks.

Workspace creation and observation writes use the real local Flask API and SQLite database. The repeatable suite controls weather responses to test a 503, successful retry, zero values, and source/time metadata. Separate visual smoke checks also exercised the actual Open-Meteo forecast through Flask at all four widths.

## Results

| Verification | Result |
| --- | --- |
| Full guest workflow, drafts, save failures, and account return paths | 24 browser tests passed across four widths |
| Native symptom controls and result keyboard focus | Passed |
| Guest workspace isolation | Passed |
| Axe WCAG A/AA and WCAG 2.1 AA scans of Today, Fields, and checklist | Zero violations at all four widths |
| Axe scans of login and signup | Zero violations at all four widths |
| Live-weather visual checks and zero-probability display | Passed |
| Existing symptom unit tests | 6 passed |
| Existing Flask workspace/weather tests | 10 passed |
| Root production build and GitHub Pages build | Passed |
| Lint | Passed, with the same 10 existing shared-component warnings |
| Advisory route layout smoke checks | No horizontal overflow at 390px and 1440px across ten routes |

Axe and viewport emulation do not replace physical-device or human accessibility testing. Advisory feature predictions and external services were not end-to-end validated; their shared shell/navigation and layout were smoke-tested. Existing legacy data and logic remain separate from the guest release. The build continues to report an outdated Browserslist dataset warning.

## Screenshots and local setup

README screenshots were refreshed from the running local app with actual weather and a real saved observation. The banner is illustrative imagery rather than a photo of North field. Vite runs on port 8080 and Flask on 5000. Deployment remains manual-only; this change does not publish a site.
