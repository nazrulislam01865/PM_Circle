# Public header restoration and PMwaypoint spelling

Base: Archive 7(2).zip. Reference: Archive(2)(1).zip.

- Restore the reference's centered guest navigation, compact Search control and original popover. Preserve current visibility filtering, touch/keyboard behavior, logo configuration, dynamic offer bar and footer. Keep admin login logo-only and member/admin navigation intact.
- Normalize active application copy to PMwaypoint, including page titles, emails, default content, AI prompt defaults, download names and template text. Preserve historical migrations and records, source filenames, URLs, and identifiers.
- Forward-only migration normalizes saved public content, course metadata, editorial settings, published legal content and active AI prompts. Existing legal/prompt versions are retained; no new tables. Do not run against production without a database backup. Custom uploaded logo artwork is not edited; replace it through Site branding if it contains old lettering.
- Deploy frontend and backend together. Run `php artisan migrate --force`, `php artisan optimize:clear`, and rebuild frontend (`npm run build`); restart queue workers. Existing compiled assets in the archive are not rebuilt here. Laravel dependencies and node_modules are not bundled. Live database migration and visual browser testing not performed.
