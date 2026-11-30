# Explore AI public page

## Scope
- Public `/explore-ai` Inertia route, shared PublicLayout (including member layout when applicable), header, footer and breadcrumb.
- Prototype hero, four statistics, eight independently collapsible feature panels, sticky desktop navigation, final call-to-action, AI disclaimer and back-to-top link.
- First four panels open initially. Feature navigation expands the selected panel, supports hash links, and does not make server requests.
- Existing homepage AI CTA and footer placeholders resolve to the new route. Explicit custom admin destinations remain intact. The resume page's AI Tools breadcrumb points to the new page.
- Existing AI tools, permissions, queues, credits and billing are unchanged. No database migration or new dependency.

## Design and content decisions
- Approved Inter typography, centralized semantic colors, control heights, radius and spacing take precedence over the prototype's condensed font and standalone header/footer. The page uses the existing public rail; members retain their existing shell.
- Photos are cropped from the user-provided screenshot, compressed as local WebP files, and use the existing HomePhoto fallback. The source screenshot is low resolution; replace the files with original photography if available.
- The figures 3, 88%, 39%, and 8 are retained. The 88% and 39% descriptions identify the original study/survey rather than imply PMWaypoint outcome statistics. Sources link to PMI, Harvard Business School, and the World Economic Forum.
- Collapsed feature content was not visible in the screenshot. Its explanatory text has been authored consistently with the existing product. The AI Event Assistant is a planned use case; its CTA uses existing event listings, not a new AI endpoint.
- Public reading, expansion and source links do not make AI calls. The protected interview CTA uses ordinary navigation so Laravel authentication controls the destination.

## Verification
- 26 targeted Node static regression checks passed, including new Explore AI checks and existing homepage/footer/resume checks.
- PHP syntax checks for changed PHP files, TypeScript transpilation and CSS parsing passed.
- Isolated Chromium render using updated page components and the archive's compiled shared layout, mocked Inertia props and illustrative icon stubs: guest widths 320, 390, 768, 1024, 1184, 1440; member widths 320, 390, 1440. Verified no document overflow, initial disclosure state, feature navigation, Enter collapse, event CTA and member/guest resume link. Local image bytes were embedded in the test harness because network navigation is blocked.
- Full Laravel tests and production frontend build not executed: vendor/node_modules are absent. Actual runtime route responses and exact image/font parity require local integration testing.

## Apply
Preserve .env, database, and uploaded media. Run `php artisan optimize:clear`, `npm run types:check`, `npm run build`. Clear the shared Laravel cache so cached footer destinations refresh. No migration or reseed required. Open `/explore-ai` directly or use the homepage AI Tools link.

## Sidebar and guideline correction
- The previous active state changed only on clicks/hash changes. The active link now follows the last feature crossing the header-adjusted reading line on upward and downward scrolling, including long open articles and the final visible feature at the bottom of a short member page. The scroll listener is passive and coalesced into an animation frame; observers handle disclosure and header size changes. All listeners/observers are released on unmount. No URL updates or requests are triggered by passive scrolling.
- Existing links still open their feature and use native hash history. Direct hash navigation is restored after rendering. Header and offer-banner offsets are measured from the rendered shell and shared between sticky navigation and anchor targets.
- Heading sizes and line heights now match H1/H2/H3/H4 roles; the hero lead uses the guide lead token; card padding and grid gaps use centralized values; source and back-to-top links are underlined. No shared stylesheet or unrelated layout is changed. The smaller feature headings are intentional to satisfy the approved H3 typography role.
- Seven targeted static checks pass. Isolated Chromium checks (actual page source, compiled shared layout, mocked Inertia data and icon stubs): six guest widths and three member widths without offer; eight guest widths (320, 390, 540, 720, 768, 1024, 1184, 1440) and three member widths (320, 390, 1440) with offer. Manual scroll in both directions, each of eight sections, long cards, active-link uniqueness, hash navigation/back, disclosure, offer dismissal and overflow were checked. The 720px width tests reflow equivalent to a 1440px viewport at 200% zoom, not actual browser zoom. Production build, full type checking, actual zoom and a complete accessibility audit remain unverified.
- Rebuild frontend assets after extraction; the archive's pre-existing public/build files are not regenerated here. No migration, queue restart, new dependencies or backend changes.
