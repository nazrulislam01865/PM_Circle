# 02 — Shared Brand System, Navigation and Application Shell

## 1. Authority and consistency

Use the values and principles in the Master Specification V1.0. Apply one shared system to Home, Daily Challenge, News & Insights and Community. Module distinction must come from composition and content, not separate palettes, typography or visual brands.

The screenshot references show a desktop page shell; the master specification also defines mobile navigation and responsive behavior. Implement both. Do not copy the older blue/Inter values from the archived HTML design guide or assume the current CSS token file already matches the approved specification.

## 2. Brand tokens

Define canonical tokens once. Reuse them in page CSS and shared shell styles; do not repeat literal hex values in individual page stylesheets.

```css
:root {
  --pmw-primary: #5535D4;   /* Electric Violet */
  --pmw-accent: #40DCC0;    /* Fresh Mint */
  --pmw-ink: #211D35;       /* Deep Ink */
  --pmw-surface: #F8F7FC;   /* Soft Lavender */
  --pmw-white: #FFFFFF;
  --pmw-muted: #716D80;     /* Slate Grey */
  --pmw-space-unit: 8px;
  --pmw-radius-card: 12px;
  --pmw-radius-button: 8px;
  --pmw-content-max: 1280px; /* working maximum from the spec */
  --pmw-reader-max: 760px;
  --pmw-font: "Space Grotesk", "Noto Sans Bengali", sans-serif;
}
```

Use accessible border, divider, focus and semantic states derived from the approved colors. Mint is an accent, not small low-contrast body text on white. Keep error/warning/success states semantically distinct and pair them with text/icons, not color alone.

### Token migration safety

1. Audit `pm-design-tokens.css`, `pmwaypoint.css`, `app.css`, shell styles and all four target page styles.
2. Identify every consumer of existing `--blue`, `--ink`, `--font-ui`, `--pm-guide-*` and legacy aliases.
3. Introduce canonical `--pmw-*` tokens in the central token layer or a dedicated shared approved-token layer. Do not globally remap legacy aliases until the full consumer impact is understood.
4. Use the same approved token definitions for all four target pages and the header/footer variant that appears on those pages.
5. Verify unrelated admin/member/course/auth pages do not change unexpectedly. If a global replacement is needed to make the shared shell consistent, capture before/after screenshots of affected shared-shell routes and document the scope.

## 3. Typography

- Latin text: Space Grotesk, weight 400–700.
- Bengali fallback: Noto Sans Bengali.
- Master spec weights: use native 700 for bold; do not request a synthetic 800.
- Do not use Inter, Chakra Petch, Arial or newspaper serif as a substitute for the approved primary font.
- Verify all font-face declarations, fallback order, font-display and Bengali glyph coverage.
- If Space Grotesk is not available in approved local/project assets, note the missing asset and do not sign off pixel/typography parity. Do not silently mark a fallback as equivalent.

| Role | Desktop | Mobile | Weight |
|---|---:|---:|---:|
| Hero headline | 46px | 32px | 700 |
| H1 / page title | 40px | 28px | 700 |
| H2 / section title | 32px | 24px | 700 |
| H3 / card title | 24px | 20px | 600 |
| H4 | 20px | 18px | 600 |
| Subheadline | 20px | 18px | 500 |
| Body / general UI | 16px | 16px | 400 |
| Long-form body | 17–18px | 16–17px | 400 |
| Navigation / button | 14px | 14px | 500–600 |
| Caption / metadata | 12px | 12px | 400 |

For reading surfaces, use 1.7–1.8 line height, 16–20px paragraph gaps, left alignment and 60–75 characters per line.

## 4. Layout, spacing and responsive rules

- 8px base spacing rhythm. Keep section spacing consistent and aligned to the same content rail.
- Working desktop max content width: 1280px, centered. Use consistent gutters and avoid arbitrary page-specific max widths.
- Cards: 12px radius; button radius: 8px. Borders subtle and neutral; shadows minimal.
- Desktop feed/sidebar composition: approximately 70:30 where specified.
- Desktop content padding: 24–32px; section gaps: 64–96px, adapted on smaller screens.
- Breakpoints are implementation recommendations, not fixed product contracts: mobile below 768px, tablet 768–1023px, desktop 1024px and above. Use content-driven changes where needed.
- Validate 320, 360, 390, 768, 1024, 1280 and 1440px viewport widths.
- No horizontal overflow. Inputs and controls become full width or wrap cleanly on narrow screens. Tabs can horizontally scroll without wrapping into broken multi-line controls.
- Card grids: three columns desktop, two tablet, one mobile where the page specification calls for a grid.
- Editorial asymmetry collapses in logical reading order. Main content precedes contextual sidebar on mobile.

## 5. Shared navigation and shell

### Desktop navigation

Follow CN-00:

`[PMwaypoint] [Home] [Daily Challenge] [News & Insights] [Community] [Explore ▾] [Search] [Saved] [Notifications] [Avatar ▾]`

The old screenshot/archive may show Courses and AI at PMwaypoint as direct top-level links. The approved master navigation consolidates future/secondary modules under Explore. Do not add extra top-level navigation links that conflict with CN-00. Explore should use the central module registry and show future tools as clearly coming soon, not as active workflows.

### Mobile navigation

- Compact top header with brand, search and account/notification access.
- Persistent bottom navigation: Home, Challenge, News, Community, More.
- More opens the centralized module launcher and account shortcuts.
- Add safe-area padding and ensure the bottom bar never covers cards, submit actions or pagination.
- Selected state must be clear without relying only on color.

### Shared account/navigation behaviors

- Guest header uses Sign in / Join free where applicable; do not expose member-only actions.
- Member header preserves account, search, saved and notification behavior.
- Active module is visually clear.
- Use route registry/central navigation configuration where present; do not duplicate arrays in every page.
- Preserve role and entitlement rules. A guest preview must not imply that private member interactions are available.
- Reuse existing footer; adjust only its shared target-page appearance if necessary. Preserve support, legal and product links.

## 6. Shared primitives

Reuse or standardize existing components for:

- Wordmark and header navigation
- Page container and section spacing
- Buttons and icon actions
- Input/select/filter controls
- Tabs and segmented views
- Article/challenge/community cards
- Topic and content-type labels
- Avatars and identity privacy states
- Bookmark/save action
- Empty, loading, skeleton, error and success states
- Modals/dialogs and toasts
- Footer

Do not build a second copy of a component that already exists. If an existing component cannot support the approved composition, extend it compatibly and keep its existing call sites working.

## 7. Interaction and accessibility

- Semantic elements and heading hierarchy; one logical H1 per page.
- Keyboard-operable tabs, menus, modals, card actions and filters.
- Visible focus ring using the approved focus token.
- Modal focus trap, Escape close, focus return, scroll lock and accessible title/description.
- Touch targets approximately 44px, especially action buttons and icon controls.
- Proper labels for every field; do not rely on placeholder-only labels.
- Meaningful image alt text. Decorative images use empty alt text.
- Respect reduced-motion preference.
- WCAG AA contrast target; verify normal text and controls.
- Announce loading, pagination and action errors through appropriate status/alert semantics.
- Support zoom and reflow; no fixed heights that clip content.

## 8. Image and visual asset policy

The master specification says no image generation in this delivery. Use approved assets already in the repository. Search the asset manifest and existing media before creating placeholders. Do not use screenshot crops as production photos, random stock images or invented editorial photography. Missing photography must use an intentional placeholder with the correct aspect ratio, focal layout and descriptive alt handling; record the asset gap for final handoff.
