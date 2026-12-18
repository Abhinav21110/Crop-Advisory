# CropCare interface

## Reference and scope

The guest UI adapts **Figma Simple Design System**, selected through the Figma plugin from the subscribed community kits. Reference file: https://www.figma.com/design/Ri0bvLTBUZjXX7JcwxxakV/CropCare-UI-revamp

Imported references are Button (`1:838`), Textarea Field (`1:842`), Checkbox Field (`1:849`), and Card (`1:859`). The plugin returned design context and screenshots for Button, Checkbox Field, and Card. The Starter-plan MCP limit blocked Textarea Field context and prototype interaction reads. This is a component-kit adaptation, not a full dashboard-template import or pixel-identical copy. The Figma file contains component references, not finished app screen designs.

## Direction

An Operate surface for field tasks. Neutral light workspace, white bordered surfaces, restrained forest-green primary actions, Inter throughout, and a permanent desktop navigation column. Phones receive a compact header with two clearly labeled navigation choices and one content column. Preserve actual product behavior and data; add no charts, synthetic metrics, or unused controls.

## Tokens

| Role | Value |
| --- | --- |
| Workspace | `#f6f7f8` |
| Surface | `#ffffff` |
| Primary text | `#242628` |
| Secondary text | `#5d646a` |
| Action | `#25563c` |
| Action hover | `#193d2b` |
| Suggested-check surface | `#edf3ee` |
| Border | `#dce0e3` |
| Surface radius | 12px |
| Control radius | 8px |
| Content spacing | 20–28px between peer surfaces; 20–24px inside |

All guest typography uses Inter. Page titles are 30px on desktop and 26px on phones. Form input text is 16px. Secondary metadata is at least 12px. Forest green carries the action and field context; gray carries navigation and supporting facts.

## Components and states

Reuse the repository Button, Textarea, and Card primitives with scoped guest styles. Keep native labeled checkboxes with a minimum 58px row target. Use complete surface borders without shadows. Show selected symptom rows with both the native check and a pale background. Keep pending, error, retry, empty, success, and focused states visible.

Today presents field context, the symptom-check link, one suggested check, and weather alongside the observation form and journal. Fields is a single linked field surface. The symptom screen uses a bounded form and a separate result surface. Its desktop width intentionally supports comfortable reading.

## Boundaries

Styles live in `src/pages/field-experience.css` under `.field-app`. Legacy advisory screens and shared primitive defaults retain their styling. The API contract, persistence, and symptom-matching rules remain unchanged.
