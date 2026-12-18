# Local guest-demo review

This report describes the previous interface. For the current design and its verification, see [UI revamp review](design/UI_REVAMP.md).

Reviewed on 17 December 2026 using local Vite and Flask servers. No deployment was performed.

## Environment and scope

- Node.js 26.7.0, npm 12.2.3, Python 3.12.14.
- Chromium 151 controlled with Playwright Core in fresh browser contexts.
- Complete guest workflow at 390 × 900 and 1440 × 900 CSS pixels.
- Additional layout checks at 320px and 768px widths.

These are browser viewport checks, not physical-device testing. The guest demo includes Today, Fields, the journal, weather, and the wheat checklist. Legacy advisory screens and account flows are outside this review.

## Browser results

| Check | Mobile 390px | Desktop 1440px |
| --- | --- | --- |
| Open a sample field from a fresh session | Pass | Pass |
| Save an observation through the real Flask API | Pass | Pass |
| Find the observation after reload | Pass | Pass |
| Open Fields, reopen North field, and find the note | Pass | Pass |
| Show real weather location, source link, and retrieval timestamp | Pass | Pass |
| Simulate a weather 503 and save a journal note through Flask | Pass | Pass |
| Reload during the weather outage and find the note | Pass | Pass |
| Retry weather and recover with a controlled valid response | Pass | Pass |
| Display zero temperature and zero precipitation chance | Pass | Pass |
| Match powdery mildew, stripe rust, and leaf rust individually | Pass | Pass |
| Return Unsure for empty, general-only, or conflicting selections | Pass | Pass |
| Clear an old result when symptoms change | Pass | Pass |
| Focus the result heading after submission | Pass | Pass |
| Activate skip link, toggle checkbox with Space, submit with Enter | Pass | Pass |
| Keep notes isolated from another fresh guest session | Pass | Pass |
| Avoid horizontal page overflow | Pass | Pass |
| Avoid uncaught JavaScript errors | Pass | Pass |

Weather outage and recovery checks intercept only the weather response in the test browser. Workspace creation and journal saves use the actual local API and SQLite storage. Healthy weather checks use the actual upstream forecast through Flask.

## Interface review

The Taste skill inspector reviewed Today and the checklist at 1440px, 768px, and 390px. Today reported zero failures and zero warnings. The checklist reported zero failures and one desktop whitespace warning. Its centered, bounded form keeps symptoms easy to scan; widening the form or adding filler would reduce its usefulness.

Visual review found the weather retrieval details too close to the numeric readings. A 10px gap now separates those groups. The remaining interface keeps readable type, a quiet green palette, labeled navigation, native checkboxes, and full-width primary buttons on phones. Symptom rows have touch targets at least 50px high.

### Taste critique

- Seen first — the field check and the observation form; on the checklist, the visible leaf symptoms.
- Design idea — a simple field notebook, with the next check beside the saved observations on desktop and a single column on mobile.
- Live actions — save a field note, retrieve local weather, or compare leaf symptoms.
- Layout — shared header, field context, suggested check with forecast, observation form and journal; a focused form for symptoms.
- Review scores — design 7.5, usability 8, creativity 7, content 8; weighted score 7.6/10. These are internal design judgments.
- Main finding — weather metadata needed more separation. The narrow checklist and mobile scrolling are intentional tradeoffs for legibility and simple controls.

## Repository checks

| Command | Result |
| --- | --- |
| `npm run lint` | Pass, with 10 existing warnings in shared/legacy components |
| `npm test` | 6 tests passed |
| `npm run build` | Pass |
| `npm run build:gh-pages` | Pass, build only |
| `.venv/bin/python -m unittest discover -s backend/tests -v` | 10 tests passed |

The build reports an outdated Browserslist dataset. It does not prevent the build. The guest API health check reports `success: true` and `model_loaded: false` as expected.

## Repeat the main workflow

1. Start both servers using the README instructions, then open a private browser window at `http://localhost:8080`.
2. Open the sample field, write an observation, save it, and reload. Confirm the note remains in Field journal.
3. Open Fields, then North field. Confirm the same note appears on Today.
4. Open Check leaf symptoms. Submit without choosing anything to see Unsure. Select only the spots-in-rows symptom and submit to see Stripe rust as a possible match. Changing a choice should clear that result.
5. Use Tab, Enter, and Space to repeat the navigation and form actions. Confirm the skip link reaches the main content and the result receives focus.
6. In browser developer tools, block `/api/workspace/weather`, reload, and save another observation. Reload again to confirm it persists. Unblock weather and choose Try again.
7. Repeat at phone and desktop widths. Open a second private session to confirm it starts with its own empty workspace.
