# Positivus redesign verification

GATE: OPEN 20 (rounds used up). This is not a Taste gate pass.

## Scope

Replaced the forest/cream identity with the user-selected Positivus visual language across guest, account and shared advisory surfaces. Kept native form controls and existing feature behavior. Space Grotesk is self-hosted with its SIL Open Font License. The reference font and solid shadows intentionally follow the pinned template rather than generic-style detector advice.

The public Figma Community URL did not provide inspectable node metadata. The creator's published preview was inspected; no exact pixel-measurement claim is made. No Positivus agency content, testimonials, logos or illustration were added to the farming product.

## Local verification

- Type checking, ESLint, six Node domain tests and production build pass (`npm run check`). ESLint retains nine existing Fast Refresh warnings, zero errors.
- Subpath production build passes (`npm run build:gh-pages`); the font is emitted as a Vite asset, avoiding a root-only font URL. No deployment ran.
- Twenty-three backend tests passed before presentation edits; no backend code changed.
- Browser coverage spans 320×850, 390×844, 768×1024 and 1440×900. It exercises field creation/selection, seasons/archive/restore, drafts, save/retry/race/reload, follow-up lifecycle, weather failure/retry, all checklist outcomes and reviewed journal saves, private photos/comparison, CSV export, keyboard navigation and automated WCAG AA scans.
- Added first-run overflow checks after font loading and an advisory-dashboard accessibility scan to catch theme regressions beyond the guest workflow.
- Initial run: 50/52 passed; the two failures identified the desktop/tablet mobile-menu toggle. Corrected CSS specificity; subsequent guest suite passed 52/52. The final run passed **52/52 in 49.1s**, including the advisory contrast regression checks.
- Direct Playwright smoke through `http://100.104.48.32:8080/`: open sample, save observation, reload and find the saved note; no phone overflow. This tests the tailnet interface from the host, not a physical remote device. Listeners remain loopback for Vite/API and tailnet-only for the forwarder.

## Visual review

README captures were regenerated from isolated sample workspaces using `scripts/capture-demo.mjs`. Parent inspected desktop, mobile, field management, symptom results, account and advisory renders. Independent GPT-6 Luna finish review: **ship** at the supplied visual scope; exact Figma parity and physical-device use remain unverified. Temporary account/advisory captures are review-only, not shipping assets.

Corrected issues include 320px first-run header overflow, excessive field-banner height, squeezed phone task titles, touching field-action buttons, indistinguishable hovered/checked symptom styling, inconsistent initial action heights, desktop menu visibility, dark heading/price text on dark backgrounds and low-contrast success text.

## Open design-tool findings

Taste's final empty-workspace scan retains all 20 findings below; none was silently waived:

- `button-styles` twice: brand, active navigation, outlined navigation and actions counted as different button styles.
- `copy-fact`: first-run headline has no numeric marketing fact. It describes the existing journal; no number or claim was invented.
- `links` five times: HashRouter routes (`#/`, `#/fields`, `#/dashboard`) classified as missing in-page anchors. Browser navigation tests cover them.
- `focus-ring`: pointer-focused main suppresses its outline only under `:not(:focus-visible)`; keyboard skip-link/focus tests pass.
- `moment-none`, `hero-screen`, `section-height`, `one-section`: marketing scene/full-screen section expectations are not implemented in the task-oriented journal.
- `container-edges` six times and `container`: no marketing `.wrap` and a narrower first-run panel than the full navigation. Working app layouts retain their own responsive containers.

Six nonblocking checker warnings remain: asset/copy/action/button-contrast/share-meta categories. The gate's previous real overflow, action-height and supporting-text contrast findings were corrected before its final run. The Impeccable detector invocation required a CDP connection and did not produce a scan; no detector pass is claimed. Existing approved Inter detector exception is historical; Space Grotesk's value-specific exception records the current explicit reference choice.

## Boundaries

Local and tailnet only; no hosting or Funnel. Browser checks do not replace farmer interviews, physical-phone outdoor testing or agronomic review. Guest records remain scoped to each browser's cookie. Existing account/advisory demonstrations are separate from the verified guest journal and do not acquire new live-data or diagnosis capabilities through this redesign.
