# Shared workspace tabs — 2026-12-01

## Scope and visual contract

Use the course details tabs as the visual source of truth. `resources/css/pm-workspace-tabs.css` contains the shared contract, imported after existing workspace and responsive styles. It uses the existing Inter typography, theme tokens, 44px minimum target, 20px icon, 8px icon gap, 20px desktop tab gap (12px on narrow rails), 3px blue selected underline and 1px baseline divider. Inactive text uses the normal ink token. No filled or outlined tab buttons, no separate PMP vertical dividers, no duplicated feed divider. The original course detail tab rules have moved to the shared stylesheet. Existing per-page classes remain layout and backwards-compatibility hooks; the shared style explicitly opts in only the selected navigation elements.

## Updated views

- Course details (visual reference): `components/learning/CourseDetail.tsx`.
- PMP/other simulator dashboard, question explanation and review explanation tabs: `components/exam/PmpWorkspacePanels.tsx`, `ExamShared.tsx`, `PmpReviewExplanation.tsx`.
- Daily Challenge scenario library: `pages/scenarios/Index.tsx`.
- My Profile: `components/profile/ProfileWorkspaceHeader.tsx`.
- Home and community feed: `components/community/FeedScopeTabs.tsx` (shared by both) and guest links in `pages/community/Feed.tsx`.
- Members directory and member profile: `pages/members/Directory.tsx`, `Show.tsx`.
- Account settings and standalone Security/Appearance navigation: `pages/settings/account.tsx`, `components/dashboard/MemberSettingsPage.tsx`.
- Public homepage hero slide selectors: `components/home/v2/HomeHero.tsx` (existing previous/next controls retained).
- Achievements: `pages/account/Achievements.tsx` converts four view buttons to tabs; action buttons remain unchanged.

All React paths above are relative to `resources/js/`. Icons are from the existing Lucide dependency, decorative and accompanied by visible text. Existing click handlers, Inertia links, conditional visibility, query filters, focus behavior and sticky navigation are retained. Existing lesson shortcuts, admin tabs, carousel dot indicators and ordinary action buttons are out of scope. On narrow screens, overflow stays within the tab bar (as in the course detail reference), rather than expanding the page. No additional API requests, database operations, packages or migrations.

## Verification

- 71/71 focused Node regression checks passed, including 18 new shared-tab contract checks. One original test asserted the course detail active tab before the resource access gating was introduced; it failed in the unmodified archive. The assertion was updated to verify the actual existing gated expression without changing that behavior.
- 14/14 changed TSX files passed TypeScript transpilation syntax checks; this is not a full type check.
- Chromium static layout fixtures using the project CSS passed 58 checks across 320, 375, 540, 768, 1024, 1440 and 1920px in light and dark themes. Checks compared computed typography, color, icon dimensions, underline, 44px targets, local scrolling, focus and page overflow. These are not full React/Inertia browser tests.
- Dependency installation using npm offline failed (`ENOTCACHED` for yuku-parser). Environment Node 22.16 is also below the installed Vite Plus 22.x minimum of 22.18. Full application build and live testing were not performed.

## Deploy

Use the full archive or apply the changed-file archive. Use the project's supported Node version (22.18+ in the 22.x line), then run `npm ci`, `npm run types:check`, `npm run build`, and `php artisan optimize:clear`. No database migration is introduced by this update. If previous migrations are pending, follow the normal release process. Verify real pages and keyboard/mobile interactions in staging before production.
