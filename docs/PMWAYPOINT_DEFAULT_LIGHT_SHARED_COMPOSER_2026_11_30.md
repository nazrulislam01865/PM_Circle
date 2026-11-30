# Default light appearance and shared public post composer

Source: Archive(5).zip. Only the appearance defaults and public composer are changed.

## Implementation
- `app/Http/Middleware/HandleAppearance.php`: missing/invalid preference defaults to light; validated explicit modes remain valid.
- `resources/views/app.blade.php`: server fallback and early theme script default to light before CSS/React.
- `resources/js/hooks/use-appearance.tsx`: client startup, SSR and storage-event fallback default to light. Explicit Light, Dark and System settings remain persisted via existing localStorage/cookie logic. A browser that previously saved System will continue to respect it; choose Light in Account settings to change that choice.
- `resources/js/components/community/GuestDiscussionComposer.tsx`: reuses `PostComposerCard` on the existing public homepage and discussions page. Each action opens the existing join flow with the matching action description. No guest posting request or new endpoint.
- `resources/js/components/community/PostComposerCard.tsx`: optional prompt prop preserves administrator-managed homepage copy. The old default `Start a discussion` is normalized to the shared member prompt, and new default config in `config/homepage-v2.php` matches the member composer.
- `resources/css/pm-post-composer.css` and `pm-home-v2-sections.css`: shared design tokens and card styles, public placeholder initials, no duplicated card spacing or old guest-only composer rules. Member composer, editor, moderation and access rules unchanged.
- Three targeted regression test files updated for the new behavior.

## Verification
- PHP syntax passed for both changed PHP source files. TypeScript transpile syntax passed for changed hook/card/wrapper and post type definitions.
- 19 of 21 targeted source and VM regression checks passed. The two failures in communityComposerReuse.test.mjs (stale moderation query and polling assertions) reproduce against the original uploaded archive. No unrelated changes were made to fix them.
- Isolated transpiled JSX callback checks passed for all four guest entry buttons, custom/default/legacy prompt variants, member post-type callbacks and disabled state. These use a mock JSX runtime, not a running React app.
- 24 Chromium representative layout checks passed at 320, 390, 768, 1024, 1280 and 1600px, in both themes and both public contexts, using actual shared component markup and project CSS. Checked overflow, minimum action height and early theme fallback under dark OS preference. These are not full Laravel page tests.
- Full Laravel, frontend type checking and production build were not run: project dependencies are not installed in the archive.

## Deployment
Preserve existing .env, storage, database and production settings. No migration or new dependency. Install existing locked dependencies if missing. Run `npm run types:check`, `npm run build`, `php artisan optimize:clear`. Old compiled public/build assets and generated bootstrap cache files are excluded from this delivery to avoid serving stale styles/scripts. Build before serving the updated release. Existing stored user theme choices are intentionally preserved. No production deployment performed.
