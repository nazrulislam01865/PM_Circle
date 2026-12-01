# Member header avatar and breadcrumb spacing

Source: Archive 3(3).zip. Scope: signed-in account header and Scenario Library heading spacing.

## Root causes and changes

- `LearningOverview::shell()` loaded the profile but did not include the avatar or member ID. PMP index, result and review and older learning routes use this projection. Add both existing values without another query. The existing `ProfileMediaUrl` accessor and media route continue to handle uploaded photos.
- Both member header variants render `DashboardHeader`. It now prefers the shared `auth.user` identity over the page-specific projection, including explicit null for a removed avatar. Legacy `auth.user.avatar` and shell values are fallbacks only when the newer field is absent. No additional fetch, storage change, or disclosure of another member's private data. The separate admin account header is intentionally unchanged.
- The member Scenario Library wrapper added a 16px top inset even though the shared breadcrumb already has a 16px bottom margin. Remove the redundant member-only top padding in `pm-member-pages.css` and its duplicate in `pm-member-body.css`. Match My Learning's 8px title-to-description and 16px heading-bottom spacing using existing tokens. Public/guest padding is unchanged; no unrelated layout or tab changes.

## Verification

- 27 focused Node regression checks passed, including shared header, breadcrumb, scenario and PMP contracts.
- The actual changed DashboardHeader TSX transpiled successfully; six mocked JSX/hooks cases passed (missing shell avatar, stale shell avatar, removed photo, legacy alias, fallback, no shared identity).
- PHP syntax checks passed for changed PHP source and new feature test.
- Chromium fixture with actual project CSS reproduced 16px vs 32px breadcrumb gap before changes and 16px vs 16px after. 58 checks passed at 320, 375, 540, 768, 1024, 1440 and 1920px in light and dark themes, plus unchanged guest top padding. This is a static layout fixture, not a live application test.
- Added `tests/Feature/Navigation/MemberHeaderAvatarTest.php` covering the shared Inertia avatar across dashboard, My Learning, Scenario Library, learning catalogue, community, members, settings, profile and PMP routes, and explicit photo removal. Not executed here: Laravel vendor dependencies and required PHP extensions are unavailable. Full npm build/type check not executed: node_modules unavailable and environment Node 22.16 below supported Vite Plus 22.x minimum.

## Deployment

No new migrations or dependencies. Use the supported Node version (22.18+ within 22.x), run `npm ci`, `npm run types:check`, `npm run build`, `php artisan optimize:clear`. Run `php artisan test --filter=MemberHeaderAvatarTest` in the testing environment. Confirm actual uploaded photo renders on the PMP dashboard, review/result and all signed-in pages; a genuinely missing or broken media file should still fall back to initials. Verify profile replacement/removal and breadcrumb spacing in the deployed application.
