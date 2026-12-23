# Software · CropCare field notebook

Operate mode, code-led. The existing Osler colors and bilingual fonts retain the familiar brand while a new field landscape and a task-first workspace give CropCare its own identity.

## What needs to change

The deployed Next.js entry repeats setup headings. The sample is separate and easy to miss. A returning grower must scan a long sequence of unrelated forms to find a note. Follow-ups from different fields appear together, and weather setup expects coordinates. Build in `apps/web`, leaving legacy recovery, API contracts, deployment and private records alone.

## Ranked work

1. **Entry and daily workspace.** Start as guest, sign in, or try the labeled sample. Show one field creation task at first use. With records, show field context and an observation shortcut, daily work, journal, concerns, and field and season tools. Keep unsaved drafts mounted and account recovery reachable.
2. **Follow-up planner.** Offer field scope and due-state filters, meaningful counts and reset. Use each task's time zone. Keep completion, recurrence, cancellation and rescheduling working.
3. **Journal retrieval.** Search observations and filter by date in the selected season. Download matching notes as a spreadsheet-safe bilingual CSV without photos or private links. Preserve existing visit actions.
4. **Weather setup.** On request only, fill a location draft from the browser. Confirm before saving, handle denial or timeout and keep manual entry available.
5. **Sample and verification.** Keep the sample distinctly temporary. Check guest creation, reload, offline state, language, narrow screens, keyboard navigation and error handling.

## Direction contract

**THESIS** A field notebook starts at the next visit. Let the grower move directly from a due task to a record.

**OWN-WORLD** Forest green and lime frame a pale writing surface. Curved rows of planted fields mark the entrance. Labeled native controls and concise bilingual copy carry the work.

**STORY** Try a sample or start a field. Review the visit list, save a note, then retrieve matching entries for a handoff.

**FIRST VIEWPORT** Pair entry controls with the landscape on desktop. On phones make guest start and sample immediately reachable. Returning growers see field context, a visit shortcut and planner controls first.

**FORM** Third structure, a daily work column and field context rail, seed:c8751d84181dbce7. Collapse to a single reading order on phones.

**FINISH** "unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance"

## Review criteria

Check 320, 390, 768, 1024 and 1440px, English and Hindi, long names, empty and populated histories, mixed due dates, no search results and denied location. Verify that drafts and photo actions survive filtering, field switches remain guarded and closed seasons stay read-only. Confirm no sample data enters the real journal. Use the app's tests and rendered controls for acceptance. Full-screen marketing sections and looping animations would put the next action below the fold.

## References

The [Osler creator’s Figma kit overview](https://strangehelix.gumroad.com/l/osler-ui-kit) informed the Nunito and component continuity. The [GREENFIELD project](https://www.behance.net/gallery/177217071/Farm-Management-Dashboard) provided a comparison for organizing agricultural tasks and weather. These are reference descriptions only. No third-party template code, screens or illustrations are included.

## Rendered review and handoff

Local production Chromium captures show [desktop entry](screenshots/notebook-entry.png), [phone entry](screenshots/notebook-mobile.png), [a working field](screenshots/notebook-workspace.png) and [Hindi on a phone](screenshots/notebook-hindi.png). The field, wheat season, note and follow-up are synthetic local guest records. These screenshots predate final control-height adjustments below the visible area. Both vector files in `apps/web/public` were authored for this redesign. No photography, borrowed artwork or placeholder contacts are required.

The UI uses dark forest, lime, self-hosted Nunito and Noto Sans Devanagari. Use direct, task-specific wording and keep authored notes unchanged. Contrast and tap targets matter outdoors. Field setup and daily work use normal page flow with native controls. The skill's marketing hero, animated scenes and scroll effects were intentionally excluded.

Browser review covered 320, 390, 768, 820, 1024 and 1440px widths on the entry and the English and Hindi workspace. No page-level horizontal overflow was observed. At 390px, production checks confirmed that a visit draft blocked season start and close even on direct form submission. Attaching a photo also blocked closure until removal. A second field without a season correctly cleared the first field's crop. This was desktop browser emulation. Physical devices and fluent translation review remain unverified.

### Design Taste Frontend checks

**GATE: OPEN 17 (rounds used up)**. No waivers. The existing gate had two previous rounds. Its last local scan crossed the dev-to-production restart and inspected both loading and hydrated states. It reported 10 nonblocking warnings including spacing, navigation, action copy, action count and share metadata. The set of 17 open findings is below.

| Check | Count | Disposition |
| --- | ---: | --- |
| hero-fill, section-tile | 2 | The account entry leaves installation status visible on the first screen. |
| flush | 1 | The landscape runs to the edge of its frame. |
| copy-headline, copy-fact | 2 | The title and supporting copy explain the task without sales facts or metrics. |
| off-grid | 1 | The mark's inner icon is inset from the aligned header edge. |
| hero-screen | 2 | The loading indicator and offline status were evaluated as hero sections. |
| section-height, section-air, one-section | 3 | Short status messages remain compact and use semantic paragraphs. |
| container-edges, container | 5 | The app uses equal 128px desktop margins and its existing shell in place of the marketing kit's prescribed wrappers. |
| cta | 1 | Offline status was evaluated as the primary action area during loading. Guest and sample actions were verified after load. |

The performance scan on the local production entry recorded **0 failures and 4 warnings**. At 1440px and 390px, parsed JavaScript was 801.3 KiB and the scanner flagged the scalable SVG as enlarged at each width. Review bundle size in future work. No broken requests appeared. Median largest contentful paint was 316ms and 224ms respectively on this machine. These are local timings.
