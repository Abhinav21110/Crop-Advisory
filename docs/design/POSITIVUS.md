# Positivus app redesign

Software · Operate mode · code-led adaptation of the user-selected reference.

Reference: [Positivus by Olga Averchenko](https://www.figma.com/community/file/1230604708032389430/positivus-landing-page-design), with [creator listing](https://olgaaverchenko.gumroad.com/l/positivus-landing-page-design). The public Community URL is not an inspectable design-node URL; published creator previews supply visual authority. Do not claim exact measured Figma-node parity.

Farmers use this on small phones outdoors: white grounds, dark text, familiar labeled controls and 44–48px touch targets take priority. Preserve field creation, seasons, visits, follow-ups, weather failure isolation, photos, export and the small symptom checklist. No marketing claims or new product capabilities.

## Direction contract

**THESIS:** Give the working field journal Positivus's recognizable graphic language while keeping the field task, save state and next action explicit.

**OWN-WORLD:** White, #f3f3f3 gray, #191a23 ink and #b9ff66 lime; Space Grotesk as the original reference face; thin dark outlines, generously rounded panels and solid downward offset shadows. These are intentional pinned choices.

**STORY:** Open a sample or own field, record a visit, see it after reload, schedule a follow-up and optionally check leaf signs. Native controls and existing behavior remain authoritative.

**FIRST VIEWPORT:** Horizontal CropCare navigation above the working-field selector and Record visit action; a bold field identity panel, then follow-ups and journal work areas. Phone navigation stays compact and work areas stack without horizontal scrolling. The empty workspace keeps Open sample field directly available.

**FORM:** seed: none (pinned). User: “Use Positivus as the reference and implement this style across the app” and “Try to get the UI same to same as possible.” Positivus styling carries across the existing working-app topology; a marketing landing page does not replace the workflow.

**FINISH:** "unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance"

## Validation boundary

Run the existing full guest browser suite at 320, 390, 768 and 1440px, including keyboard focus and automated accessibility scans. Run type checking, lint, domain/API tests and production builds. Refresh README screenshots from the final local build. Keep the local services and the tailnet-only forwarder available; push to main without deployment.
