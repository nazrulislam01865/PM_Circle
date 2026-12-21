# Mobile prototype comparison and central design control

This change builds on `PMwaypoint-131627-Prototype-Pages.zip`, SHA-256 `879e305e3d3444b268264ec7803d66df9ba5704d6b23f5367293b829d23e58ba`. Compare with the [published Growth prototype](https://pmwaypoint-growth-prototype.md-islam-aminul.chatgpt.site/). Desktop uses the existing appearance and production actions; the only intentional layout/chrome changes apply at small widths.

## Change design values here, not in individual pages

| Central source | Scope |
| --- | --- |
| `resources/css/pmw.css` | Brand font stack and base colors. Space Grotesk uses Noto Sans Bengali as its Bengali fallback. |
| `resources/css/pm-frontend-brand.css` | Standard font sizes and weights, mobile sizing, control height/padding/radii, body text, and Growth theme roles. The branded marker retains separation from admin. |
| `resources/css/pm-design-tokens.css`, **Shared prototype screen roles** section | Additional named exact roles for policy/help, private Growth/Learning, résumé/usage, owner Profile, and mobile menu variants. These reference canonical roles where possible. Preserve intentional mobile/desktop variants unless changing the design is the task. |

Feature styles consume these roles; they still own layout, stacking, and component visibility. The dedicated A4/PDF résumé export typography stays separate from website controls. Do not substitute simulated prototype accounts, payments, privacy settings, or draft data. Stay on existing auth, admin module switches and routes.

## Mobile navigation

Keep the seven shared destination tabs, natural mobile safe areas, real log-in controls, and protected links. The mobile **More** dialogs use reference card spacing and icon sizing, with scrolling rather than clipped actions. A 320 px viewport can wrap genuine account buttons rather than clipping them like the demonstration. The default compact wordmark remains limited to the approved public screens; preserve custom branding, the previously designed homepage brand, and desktop chrome. Navbar brand/logo rendering outside this scoped change remains unchanged.

## Coverage

Uses the same 12 [public/member page families](REQUESTED_PROTOTYPE_PAGES.md) and their meaningful tabs or workspace states. See [current screen-by-screen QA](MOBILE_CENTRAL_STYLING_QA.md) and [changed-file list](MOBILE_CENTRAL_STYLING_CHANGES.md). No live deployment, database schema, permission policy, or admin source changes.
