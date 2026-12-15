# Insights settings and publishing correction

Base: Archive 6(1).zip. Changes scoped to the Insights setup form and CSS.

- The persisted server response is the baseline for tab navigation, source testing, prompt testing and cancel. The independently saved provider is excluded from dirty comparison. Actual unsaved changes still require confirmation.
- Two native radio options replace the publishing policy dropdown: Editorial approval and Publish automatically. Automatic publication retains the existing quality, permission, source verification and due-date safeguards. Selecting it enables required quality assessment. Test drafts always stay private until explicitly approved. Automatically collected research evidence is not treated as editor-verified evidence.
- The draft lead-time field has an explanation and remains paired with the timezone within scheduled generation.
- Manual and scheduled admission both obtain current CareerTrendSettings; research snapshots are preserved for in-flight jobs. The existing 400–600-word article contract is applied by AiGateway and CareerTrendArticleTemplate. No generation backend changes or additional queries.

Local testing: enable PM_AI_ENABLED and PM_AI_EDITORIAL_ENABLED in the existing .env, keep the configured Redis/database queue connection, ensure retry_after is greater than the longest editorial job timeout (120s; default retry_after 180s). Clear caches, then run `php artisan queue:work --queue=ai-editorial --sleep=1 --tries=1 --timeout=120 -v` using the configured queue name. Use only one local worker for this test if possible. For scheduled generation and automatic publishing, also run `php artisan schedule:work` if there is no existing scheduler. Click Generate test report after saving setup. Do not use a test report to test automatic publication: it deliberately remains private.

Verification: 19 Node regression tests passed; 20 PHP schedule/source policy assertions passed; both changed TS files transpiled without syntax diagnostics. Full TypeScript type check, actual Inertia browser lifecycle, database integration, provider requests, native template fixtures and production build not verified because project dependencies and required PHP extensions are unavailable. No server worker started or live AI request executed.
