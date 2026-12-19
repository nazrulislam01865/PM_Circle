# Newsletter AI Studio — Design System & Visual QA Contract

## 1. Design source hierarchy

Use the following order when making implementation decisions:

1. Supplied Newsletter screenshots — exact content structure, element order, selected states, labels, visible copy and composition.
2. Live repository's official `PMWaypoint_Design_Guidelines (1).html` and active design-token CSS — typography, color, spacing, control metrics, radii, borders, shadows, focus and shared component conventions.
3. Live repository's current `AdminLayout`, route/page patterns, responsive rules and reusable UI primitives — application integration.
4. Newsletter Markdown contracts — feature boundaries, interaction semantics, behavior, acceptance and safe inference for states not shown.

If the screenshot appearance and the existing global design system conflict, do not modify global design tokens. Map the feature component to the closest approved semantic tokens and create only narrowly scoped component-level adjustments when needed. Record an unresolved material difference in the coverage audit.

## 2. Confirmed snapshot styling architecture — verify live

The uploaded project snapshot contains:
- `resources/css/app.css`, which imports `resources/css/pm-design-tokens.css`.
- `resources/css/pm-design-tokens.css`, the centralized token source.
- `resources/js/layouts/admin/AdminLayout.tsx`, the existing admin shell.
- `--font-ui: "Inter", system-ui, Arial, sans-serif`.
- Semantic aliases including `--ink`, `--muted`, `--blue`, `--canvas`, `--surface`, `--border`, `--control-height`, and guide tokens such as `--pm-guide-ink`, `--pm-guide-blue`, `--pm-guide-line`, `--pm-guide-soft`, `--pm-guide-pale`, spacing aliases, radii and control sizes.

This is an archive-derived finding. Confirm actual live files and token values before coding.

## 3. Typography and user font controls

- Use the application's active font-family token / typography classes; do not import another font, duplicate @font-face declarations, or embed a font in the feature stylesheet.
- Respect any global user font/appearance settings. Do not hardcode Inter directly onto all descendants if the app allows a user-controlled font family; use the same CSS variable or semantic utility the rest of AdminLayout uses.
- Use existing heading, body, control, helper/meta and compact admin typography roles. Match the smaller dense admin labels in the references without changing global body typography.
- Keep character/token/date numbers aligned with tabular numerals where the shared system supports it.
- Avoid changing global line-height, button height, input sizing, heading tokens or AdminLayout typography to improve one screen.

## 4. Color, surface, borders and states

- Consume canonical tokens for ink, body/muted text, blue action, canvas, surface, line/border, control border, success, warning/amber, error, focus, shadow and disabled state.
- Map the dark navy studio bar to an existing approved dark/navy semantic token. Do not add a new global color for Newsletter.
- Map selected/active tab/card borders to the existing primary action/focus blue token.
- Use existing success/green and warning/amber tokens for Published/Ready and Held/Fallback states.
- Use existing neutral line/background surfaces for queue cards and content panels.
- Keep statuses semantically clear and never use color alone; retain labels/icons.
- If a screenshot color cannot be matched with a current token, note it in the audit and request approval before changing global tokens. A scoped Newsletter-only alias may reference existing tokens, not create new palette values.

## 5. Layout fidelity

### Shared shell
- Keep existing PMWaypoint global header/sidebar intact.
- Studio header/navigation belongs inside Newsletter body and uses its four horizontal tabs.
- Do not implement the outer Gemini/Canvas capture frame.

### Backend Setup
- Two-column setup form + persistent summary card on desktop.
- Four-stage progress navigation and stage footer match the first six screenshots.

### Review Queue
- Left article list / right editor at desktop, approximately 29/71 split within the page rail; tune from screenshot comparison.
- Keep hero image ratio 16:9 and preserve editor field order.

### Live Preview
- Preview toolbar sits above the public preview canvas.
- Desktop feed hero then 2-column published cards.
- Mobile preview width is 390 CSS pixels; it must render real mobile layout, not a scaled desktop snapshot.

### Simulation dialog
- Modal is centered with white surface, rounded corners, backdrop dim/blur, 2×2 scenario selection grid, ordered result rows, footer token status and actions.
- Use the existing Dialog primitive and modal layer tokens.

## 6. Screenshot capture/compare protocol

Capture the application body only. The Gemini logo/header, black frame, `Report unsafe content`, and `Try Gemini Canvas` UI visible around the references must be cropped out of the comparison target.

Minimum reference-to-application comparisons:

| Reference | State | Required check |
|---|---|---|
| 01 | Backend Setup / Stage 1 Auto / Weekly Days | Overall shell, two-column card, schedule builder, summary |
| 02 | Duplicate image of reference 01 | Verify duplicate reference is retained; one matching implementation state is sufficient |
| 03 | Backend Setup / Stage 1 Manual | Alternate mode card and manual topic fields |
| 04 | Stage 2 Topics & Freshness | Topic chips, audiences, regions, freshness and diversity controls |
| 05 | Stage 3 Dedupe & Fallbacks | 3-layer cards, exclusions, fallback choices, confidence gate |
| 06 | Stage 4 Quality & Tokens | SEO settings, visual style cards, two-stage token panel |
| 07 | Review & Publish Queue | Two-column queue/editor, hero, fields, status badges, actions |
| 08 | Live Preview / Feed / Desktop | Toolbar, masthead, feature story and published grid |
| 09 | Simulation modal / initial state | Backdrop, title, 4 scenarios, token footer/actions |
| 10 | Simulation / Image API Timeout result | Warning row, fallback result, token footer |
| 11 | Simulation / No Fresh News result | Empty-source warning, configured fallback rows, token footer |
| 12 | Simulation / Normal Fresh News result | Success rows, image generation, confidence gate, token footer |

Capture additional application states not explicitly supplied: Duplicate News Detected outcome; Live Preview / Article Detail View; Live Preview / Mobile 390px; queue empty/error/held; save validation/conflict; approve confirmation/rejection; fallback unavailable; modal pending/error; Memory & Logs populated/empty.

Use the same desktop viewport dimensions and browser zoom as the reference capture where possible. Compare component bounds, columns, vertical rhythm, line wrapping, field heights, media ratios, selected states, and visible text. Use image overlay/diff or side-by-side inspection; do not use compilation as visual QA.

## 7. Responsive acceptance

- Desktop: target screenshot composition; no content clipped within the page rail.
- Tablet: preserve order and readable control widths; stack columns when they become too narrow.
- Mobile: one-column editor and preview feed, controls wrap or stack, minimum touch targets use shared standards, dialogs fit within viewport and scroll internally.
- No document-level horizontal overflow at 320, 360, 390, 768, 1024, 1280 and the reference desktop width.
- `Mobile (390px)` preview state must specifically render at 390px independent of the outer admin shell width.

## 8. Accessibility and interaction polish

- Use semantic headings/regions and buttons with accessible names.
- Tab/step navigation exposes selected/current state (`aria-current`, `aria-selected`, or suitable semantic role).
- Queue cards and scenario cards are keyboard operable; do not implement click-only non-semantic divs.
- Dialog follows Radix/project patterns for focus containment, focus return, Escape behavior, background inertness/scroll lock and accessible title/description.
- Every control has a visible label; helper/error text is associated with its field.
- Validation errors are announced and placed next to the relevant field; color is not the only error signal.
- Loading/disabled states communicate unavailable actions and prevent duplicate submissions.
- Respect reduced-motion preference.

## 9. CSS isolation and shell safety

- Put feature CSS under a Newsletter namespace root or colocated component styles with appropriately scoped selectors.
- Do not use global element selectors, `body` overrides, `:root` token changes, global heading styles, generic `.card`/`.button` overrides, or broad `!important` rules.
- Prefer Tailwind classes and existing shared UI primitives; if custom CSS is required, scope it.
- Do not patch `AdminLayout` to accommodate a Newsletter-only screen unless the existing shell demonstrably prevents required integration. If shell change is required, keep it backward-compatible and run shell regression checks.

## 10. Done criteria

A screen is visually complete only when all supplied reference elements are present, the body composition is matched at desktop, responsive variants work, user font/theme settings are respected, all actions behave correctly, and no unrelated screen changes occur. Track evidence in `PROTOTYPE_COVERAGE_AUDIT.md` and do not mark an item complete without a screenshot path/test/route or other verifiable evidence.
