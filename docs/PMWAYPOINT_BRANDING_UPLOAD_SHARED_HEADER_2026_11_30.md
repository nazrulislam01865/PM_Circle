# Branding upload and shared header correction

Based on PMWaypoint_Logo_And_Migration_Fixed.zip. Frontend-only change.

- Site Branding uses ImageUploadField for local previews, drag/drop, file selection, clearing and independent default reset/undo. The reusable picker defaults remain unchanged for existing event forms; branding overrides MIME and size limits. Actual dimensions and file contents continue to be validated on the server. No upload occurs until Save branding.
- CompactWorkspaceHeader is reused by the member and admin layouts. All admin pages show search (local list), moderation shortcut and admin account menu. Existing overview-only pending count remains on Overview; no new query or member notification request is made. View website and POST admin logout remain in the account menu. Page-specific topbar action is retained alongside the breadcrumb. The mobile admin menu opens beneath the compact header, with a brand icon and toggle in the header.
- Admin sign-in uses HomeHeader, the same header used by guest member sign-in. The admin form and endpoint are unchanged; member promotions remain excluded as before.
- Branding CSS provides equal-height previews and proportional wordmark sizing, including a narrow public header adjustment to prevent overflow. No backend, migration, persistent storage or dependency change.

Verification: 30 targeted Node source regression checks passed; six modified/new TSX files passed TypeScript transpile syntax diagnostics. Chromium layout fixtures with project CSS and actual uploaded wordmark passed 320, 390, 768, 1024 and 1440 px; tested admin header, open mobile navigation, search popover bounds, preview heights, and public sign-in header. Not a running Laravel/Inertia app. Additional sidebar persistence suite: 3 pass, 1 existing premium-access source assertion fails; both asserted sidebar and test bytes match the input ZIP. Full type check, production build, interactive upload and authentication are not verified (dependencies absent).

Deploy: overlay source while preserving .env and persistent storage; npm run types:check; npm run build; php artisan optimize:clear. No new migration. Use the prior corrected rebrand migration if it remains pending. Do not reset the database.
