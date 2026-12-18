# CropCare — project case study

## Problem and useful workflow

An advisory demo is difficult to use day to day when it only shows a fixed sample field and generated suggestions. CropCare's field workspace centers on a repeatable action: choose a field, review its follow-ups, record a visit, and find the history next time.

## Delivered engineering

- React/TypeScript components for field management, crop seasons, visit journaling, follow-ups, and photo comparison, with TanStack Query for server state.
- Flask APIs and SQLite persistence, with an opaque guest-session cookie and server-side ownership checks across fields, seasons, observations, tasks, exports, and photos.
- A versioned migration that backs up and preserves the original sample journal; retry IDs for observation writes and atomic task-completion journal records.
- Field-specific Open-Meteo requests with bounded timeouts, timezone-aware forecast dates, short-lived caches, visible attribution, and independent journal availability during weather outages.
- Bounded photo decoding, resizing, metadata stripping, private retrieval, and upload errors that do not erase written notes.
- Responsive Field Studio UI, keyboard focus, labeled controls, per-field tab drafts, source validation, and browser tests using the real local API.

## Decisions and trade-offs

Keep one service and SQLite for the local release instead of introducing microservices. Use native form controls and explicit save states to keep the phone workflow predictable. Keep the wheat checker explainable and small: symptoms, possible matches, Unsure, and an optional reviewed journal note. Use CSV export before investing in analytics.

Guest access is intentionally limited: it depends on a browser cookie, and CSV export is not account recovery. Offline synchronization, server accounts, reviewed translations, and grower trials require later work. Photos are stored as bounded SQLite blobs for the single-instance demo. These decisions are visible in the README rather than hidden behind production claims.

## Suggested resume wording

> Built CropCare, a responsive field-management app using React, TypeScript, Flask, and SQLite, with crop-season journals, dated follow-ups, private visit photos, CSV export, and field-specific weather.
>
> Implemented workspace ownership checks, versioned database migration, idempotent journal writes, and fault-isolated weather requests; verified persistence, accessibility, and mobile/desktop workflows with automated API and browser tests.

Use the [release verification report](USEFUL_RELEASE_QA.md) for measured test coverage. Do not claim farmer adoption, improved yields, disease-detection accuracy, or production deployment: those outcomes have not been measured.
