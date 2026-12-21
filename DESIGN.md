# CropCare — Positivus reference system

## Visual authority

The user selected [Positivus by Olga Averchenko](https://www.figma.com/community/file/1230604708032389430/positivus-landing-page-design) and asked for its style as closely as possible across the app. This replaces the previous Field Studio forest/cream identity. The published creator preview supplies the reference; the Community link did not expose an inspectable design-node URL, so this is a faithful visual-language adaptation, not a claim of measured pixel parity with the original file.

## Tokens

| Role                       | Value                                       |
| -------------------------- | ------------------------------------------- |
| Canvas / inputs            | `#ffffff`                                   |
| Quiet surface              | `#f3f3f3`                                   |
| Ink / dark action          | `#191a23`                                   |
| Highlight / selected state | `#b9ff66`                                   |
| Supporting text            | dark neutral with at least 4.5:1 contrast   |
| Panel outline              | 1–1.5px ink                                 |
| Panel depth                | solid downward ink shadow                   |
| Panel radius               | generous rounded corners, compact on phones |
| Typography                 | locally hosted Space Grotesk, 300–700       |

Space Grotesk and the solid shadows deliberately match the pinned Positivus reference. The SIL Open Font License and source provenance live in `src/assets/fonts`. Do not reintroduce remote font requests, evergreen/cream surfaces, blurred shadows or decorative gradients.

## Working-app adaptation

This is Operate mode: farmers need a usable journal on a phone, often outdoors. Keep familiar native controls, visible labels, readable dark text, 16px form text, 44–48px targets, a visible keyboard focus ring and reduced-motion support. Use lime to identify headings, selected navigation and important task surfaces. Keep error and overdue states distinct from lime selection.

Guest navigation runs horizontally above the workspace. The working field and Record visit action precede field identity, follow-ups, journal composer, weather and saved notes. Phone layouts stack without horizontal scrolling at 320px. Supporting metadata wraps; status meaning is always written in text. Account/advisory navigation retains its established expandable mobile menu and shared visual language.

## Interaction contract

- Per-field drafts survive navigation and tab reload; failed saves keep the draft. Success applies only to the submitted text, preserving newer typing.
- Field selection persists in route queries. New seasons retain earlier notes. Archive can be reversed.
- Completing a follow-up with a note creates one journal entry. Weather errors never block visits.
- Photos belong to saved visits. Upload failure preserves the written note; descriptions name photos and comparison remains optional.
- The small wheat checklist reports Possible match or Unsure. A user reviews and edits the result before saving a leaf-concern visit. Never show a confirmed diagnosis or treatment claim.
- Guest records belong to the browser cookie. Tailnet access does not synchronize different browsers' guest workspaces.

## Implementation and evidence

Guest presentation: `src/pages/field-experience.css` and `FieldExperience.tsx`. Shared/account/advisory presentation: `src/index.css`, `src/components/studio-legacy.css`, UI primitives. Functional feature components remain in `src/components/fields`; request types remain in `src/services/fieldWorkspace.ts`.

[Direction contract](docs/design/POSITIVUS.md). README screenshots are captured from the running local app with isolated sample data; their provenance sidecars record the capture recipe. No deployment is part of this change.
