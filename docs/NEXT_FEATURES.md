# From guest demo to useful field companion

## Implementation status

The local implementation now covers real fields and seasons (phase 5), follow-ups and structured visits (phase 6), and optional photo history plus reviewed symptom notes (phase 7). The release verification report tracks checks. Phases 8–9 remain future work: offline synchronization, recoverable server accounts, language review, and grower validation. The proposed roadmap below is retained as the original plan.

## Product goal

Help a grower answer three questions: what needs attention, what happened last time, and what should I remember for the next visit?

The current release proves the basic journal workflow. Its main practical limits are the fixed sample field/location, a generic suggested check, and unstructured notes. The next release should address those limits before expanding prediction, chat, or marketplace features.

This is a proposed roadmap. Farmer interviews, field trials, translation review, and agronomic review have not yet been completed. The Field Studio visual direction stays in place. Implementation and any deployment are separate steps; the project remains local for now.

## First useful workflow

A grower adds two actual fields with their crop and location, records a field visit, schedules a follow-up, then returns to Today to find that follow-up and the previous observation. Weather belongs to the selected field. A failed forecast must never prevent recording work.

## Priorities

| Priority | Feature | Problem it addresses | Scope |
| --- | --- | --- | --- |
| P0 | Actual fields and crop seasons | The demo cannot describe a grower's own land | Add/edit/archive fields; select location and units; record crop, sowing date, and manually chosen stage |
| P0 | Follow-up tasks | A journal does not tell the grower what to return to | Field-specific task, due date, complete/reschedule, optional completion note |
| P0 | Structured visit records | Long text is difficult to scan across visits | Note plus optional visit type: general observation, irrigation, leaf concern, or other farm work |
| P1 | Photo journal | Text alone may not capture how a crop changed | One optional photo per entry initially, date, accessible description, side-by-side comparison of two visits |
| P1 | Field-specific forecast | Ludhiana weather is useful only for that sample | Confirm each field location; fetch its forecast; show local dates, source, retrieval time, and stale/error states |
| P1 | Offline field visits | Losing connectivity should not lose a record | Cached field/journal view and queued text observations with explicit pending/synced/failed states |
| P1 | Recoverable records and accounts | A guest cookie alone is fragile for ongoing use | Backend-backed accounts, explicit guest-workspace import, export/backup, access checks on every field |
| P2 | Reviewed local language support | English-only labels can exclude intended users | Choose one pilot language with growers; translate the core flow and review agricultural terms |
| P2 | Small disease-checker improvement | A possible match needs a useful follow-up | Save the selected signs as a leaf-concern observation and schedule another visit; retain Possible match/Unsure wording |

P0 and P1 indicate implementation order, not a promise that later capabilities already exist. Build each slice through UI, API, persistence, and browser verification before proceeding.

## Phase 5 — Actual fields and seasons

- Preserve Open sample field for portfolio exploration. Add a separate Add your field path.
- Ask for a field name, crop, and location. Area, sowing date, and crop stage are optional so setup does not become a questionnaire.
- Offer location search/manual selection with an explicit location confirmation. Device location is optional and requested only after the grower chooses it.
- Keep field identity and the selected crop season visible on Today and the journal. Allow manually correcting stage; do not infer an authoritative growth stage from a date.
- Archive instead of deleting fields. Preserve records when a new crop season starts.
- Generalize weather to the selected field and its timezone as part of this slice.

**Release check:** create two fields in different places; switch between them; reload; confirm independent journals, crop seasons, and weather location labels. Invalid or ambiguous locations are explained. Weather failure leaves field creation and notes usable. Existing sample workspaces migrate without losing notes.

## Phase 6 — Follow-ups and a useful Today screen

- Replace the single fixed check as the only content with the grower's due and upcoming follow-ups. Keep any generic sample suggestion clearly scoped to the sample experience.
- Create a follow-up from a field or after saving an observation. Examples of user-entered tasks are Check the north edge or Inspect the marked leaves again.
- Show overdue, due today, and upcoming tasks with field names. Complete or reschedule with one clear action.
- Add a Visit type selection to observations, defaulted to General observation. Keep the note form fast and all extra details optional.
- Let a completed task link to its observation. Record the actual completion time separately from its planned due date.
- Use in-app dates first. Push notifications and scheduled messaging are optional later features, not a dependency of the first useful release.

**Release check:** schedule a follow-up from a saved note, find it on Today, complete it with a new observation, and find both records after reload. Check date boundaries in the field's timezone, empty task lists, overdue labels, and retry without duplicate completion records.

## Phase 7 — Photo history and small disease follow-up

- Attach one optional photo to a visit. Display the date and a description; provide upload progress, failure retry, and a remove-before-save action.
- Keep chronological journal filters simple: season and visit type. Offer comparison only after two photos exist.
- Allow saving a wheat symptom-check result as a journal observation with its selected signs and reference. The grower reviews it before saving.
- Offer Create follow-up from a leaf-concern note. Do not add automatic diagnosis, confidence percentages, or treatment advice.

**Release check:** upload a phone photo, reload, compare two visits, and recover from a failed upload without losing the written note. Saving the same request twice does not create duplicate observations. A mixed-symptom Unsure result can also be saved as an observation.

## Phase 8 — Reliable use and record recovery

- Add an installable web app only once offline caching and update behavior are tested.
- Start offline support with reading existing records and recording text. Defer photo uploads and field edits offline until the simpler queue is reliable.
- Label cached weather with its actual retrieval time. An offline screen must not imply that an old forecast was just updated.
- Give each queued observation a client-generated request ID. Server-side uniqueness makes retries safe. Provide a manual retry and a visible queue; never silently discard a failed write.
- Keep authentication and media out of the service-worker cache. Clear workspace-specific local data when changing accounts.
- Replace the existing browser-local account demo with server-backed authentication before inviting real users. Preserve guest exploration and provide an explicit import into an account.
- Provide a CSV export of observations/tasks and an offline-readable field summary before building elaborate analytics.

**Release check:** save a note in airplane mode, close/reopen the app, reconnect, and see exactly one saved record. Test expired sessions, two tabs, failed sync, account switching, and cache updates. Exported records match the journal. Account recovery restores access from a second browser.

## Phase 9 — Validate locally useful language and weather guidance

- Observe a small pilot group completing the actual-field, visit, and follow-up workflows. Ask what they currently record on paper or in messages and what they repeatedly forget.
- Choose one language and one crop/region for the pilot; these decisions are currently open. Translate the complete core flow, including dates, units, errors, and offline states. Have a fluent speaker review it.
- Ask whether growers need a forecast summary, a planned-work reminder, or a sourced advisory. Do not assume a weather number automatically implies an irrigation or spraying decision.
- Only add agricultural decision rules after a relevant, named authoritative source and a reviewer have been identified. Each rule needs scope, required inputs, reasons, source date/version, and an insufficient-information state.

**Release check:** growers can add a field, save a visit, and find a due follow-up without coaching. Record confusing labels and unsuccessful steps. Ship sourced weather guidance only if its inputs and applicability are clear; otherwise retain a plain forecast.

## Architecture direction

Keep React/TypeScript/Vite, TanStack Query, Flask, and SQLite for the local single-instance release. Avoid a service split while the main workflows are still small.

Proposed relationships:

```text
workspace/account
  └─ fields
       ├─ location and timezone
       └─ crop seasons
            ├─ observations ─ optional photo
            └─ tasks ─ optional completion observation
```

- Introduce versioned database migrations before changing the one-field schema. Back up and test migration of existing sample workspaces.
- Keep existing guest API routes working during migration. Add resource-oriented field, season, task, and observation endpoints; enforce workspace ownership on reads and writes.
- Use server timestamps for recorded events. Store a task's due date as a local calendar date with a defined field timezone rather than treating midnight UTC as the grower's day.
- Scope query keys, cached weather, draft keys, and future offline queues by workspace and field. A selected field must not briefly show another field's weather or notes.
- Keep media in bounded local file storage with metadata in SQLite for local use. Validate uploaded formats and file size. Production storage is a later hosting decision.
- Keep forecast fetching independent of journal/task writes. Make retryable creates idempotent before adding offline sync.
- The current browser-local account screen is a demo, not the foundation for real-user access control. Backend ownership and session checks must protect all records when accounts are introduced.

## UI rules

Retain Field Studio rather than redesigning with each feature. Keep Today and Fields as the main navigation. Put a task list on Today and the selected field's season, journal, and photos on its detail view. Offer optional follow-ups after saving a visit rather than forcing them into every note.

Use clear empty states, named fields on every cross-field item, visible save/sync states, minimum 44px controls, 16px form text, strong outdoor-readable contrast, and screen-reader/keyboard equivalents. Ask for the minimum information needed for the current action. Avoid dense metric tiles and unsupported precision.

## Success evidence

Track behavior and task success during a consented pilot rather than adding invented impact claims:

- Can a grower add a real field and find it later?
- Can they recover the last visit and the next follow-up without help?
- Does a failed network request lose a note or create a duplicate?
- Do they return to the journal over more than one field visit?
- Which labels, units, or steps cause them to stop?

The existing browser suite should grow with each delivered slice. Retain mobile/desktop, keyboard, accessibility, weather-outage, session-isolation, and save-race checks. Add migration, multi-field separation, due-date/timezone, media failure, and offline-retry tests as those capabilities ship.

## Defer for now

An unrestricted chatbot, automatic photo disease diagnosis, crop-yield scores, fertilizer/pesticide dosage recommendations, live market integrations, and a marketplace would introduce separate data and validation problems. Revisit them only when a pilot identifies a specific need and the necessary sources exist.

**Recommended next implementation:** Phase 5, followed by Phase 6. Together, real fields, field-specific weather, structured visits, and follow-ups create a useful daily loop without needing a new prediction model.
