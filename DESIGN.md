# CropCare — Field Studio

## Approved direction

The user selected **A — Field Studio** from three visual previews and requested UX improvements across the app. The [approved concept](docs/design/field-studio-approved.jpg) is the composition reference. It replaces the earlier neutral Simple Design System adaptation. The original [Figma component reference file](https://www.figma.com/design/Ri0bvLTBUZjXX7JcwxxakV/CropCare-UI-revamp) remains part of the design exploration; it is not a current screen specification.

Field Studio combines an evergreen navigation rail, a warm white canvas, an illustrative wheat field identity banner, and a pale lime suggested-check surface. Keep the daily check and the journal as the two dominant work areas. Use the illustration as a decorative asset, and render all text and controls as native web UI.

## Tokens

| Role | Value |
| --- | --- |
| Workspace | `#faf9f5` |
| Surface | `#fffefa` |
| Primary text | `#14251d` |
| Secondary text | `#58665d` |
| Action | `#145334` |
| Rail / field banner | `#073725` |
| Suggested check | `#f0f6cc` |
| Active navigation / stage | `#d9ed80` |
| Border | `#e3e7df` |
| Card radius | 18px desktop / 16px phone |
| Control radius | 10px |

Use Inter throughout. Desktop titles range from 28–38px, the field name up to 40px; phone titles are 28px, form text 16px, and supporting metadata 12px or larger. A 10px photo caption is nonessential decorative attribution. Form controls have clear focus outlines and primary actions have a minimum 48px height. Symptom rows are at least 58px tall.

## UX decisions

- **Task first on phones.** Field identity, daily check, observation form, weather, saved journal, optional leaf check. The DOM follows this same order. On desktop, check and weather sit beside the composer and journal.
- **A direct next action.** Record what you find focuses and scrolls to the observation editor without changing routes.
- **Keep unfinished work.** Draft notes use per-field session storage so navigation and reload within the tab preserve them. These remain distinct from server-saved journal entries. Browser storage restrictions can prevent draft recovery; server saves continue to work.
- **Honest save feedback.** Editing after a save clears the old success message. Failed saves retain the note; typing during an in-flight save preserves the newer draft. A successful save removes only the submitted draft.
- **An optional checklist.** Clearly identify the field, preserve symptom selections within the tab, clear stale results after a selection changes, focus results, and provide a return-to-journal link. Possible matches never become confirmed diagnoses.
- **Clear workspace boundaries.** Explain that saved notes are associated with this browser. The guest cookie provides access; clearing cookies loses that access. More tools is labeled as requiring an account.
- **Predictable navigation.** Main guest navigation stays Today and Fields. Existing advisory pages use the same visual family, with an expandable labeled mobile menu instead of a floating, auto-hiding navigation bar. Language selection is native and works with touch and keyboard.

## Implementation

Reuse the existing Button, Textarea, and Card primitives. Guest presentation is scoped in `src/pages/field-experience.css`; advisory/account presentation is scoped in `src/components/studio-legacy.css`. Account and advisory pages retain their existing feature logic. The 70KB WebP wheat asset is generated decorative imagery with provenance alongside the file; it is not an actual field photo. On phones the image is subdued behind the field title to keep the banner compact and readable.

Existing advisory datasets and predictions are outside the guest release. Their pages receive shared shell and component styling; the complete verified end-to-end release remains the guest field workflow. No public deployment is part of this work.
