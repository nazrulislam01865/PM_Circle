# Editorial image aspect ratios from Master Data

Based on PMwaypoint_Image_Only_Credential_Fix_Updated.zip (the preceding credential fix). Both Daily Challenge and Career Trends continue to share the central image connection. The ratio selector previously used a fixed client-side array.

## Administration

Run the new data-only migration. Open Admin > Master data > Editorial image aspect ratios (`/admin/master-data?category=editorial_image_ratio`), or use Manage aspect ratios in the image connection picker. Existing presets are inserted idempotently: 1536x1024 (3:2), 1024x1024 (1:1), and 1024x1536 (2:3). Add more using a stored value of width x height without spaces (e.g. `1536x864`) and a display label (e.g. `Landscape · 16:9`). Another example is `1536x512` (3:1). Use the existing order and active controls; stored values are immutable, so create a replacement and deactivate the old value to change dimensions. A preset represents both a ratio and default resolution. No new table is needed.

Active presets are returned in the existing authenticated image connection GET, using one indexed Master Data query, with no additional HTTP request. The same central provider validation still controls which resolutions are accepted; unsupported choices are disabled for the selected model. Manual dimensions are always editable (legacy models still require standard dimensions). A nonmatching saved or manually entered size appears as manual size. Deactivating a preset affects dropdown availability only, not saved settings or permissible manual sizes. The final generation resolution remains in `ai_workspace_slots.image_size`. No job, credential, pricing, cover or publication behavior is changed. Test & save connection remains mandatory for a new verified connection. Master Data edits themselves do not make paid API calls.

## Validation

Run locally with existing dependencies and a configured test database, never the production database:

```bash
php artisan optimize:clear
php artisan migrate
node --test tests/Regression/editorialImageRatioMasterData.test.mjs tests/Regression/editorialCredentialRoutingAndLayout.test.mjs tests/Regression/editorialImageConnection.test.mjs
php tests/Regression/ImageModelCatalogueCheck.php
php artisan test --filter=EditorialImageRatioMasterDataTest
php artisan test --filter=AiWorkspaceTest
php artisan test --filter=DailyChallengeFailureAndImageWorkspaceTest
npm run types:check
npm run build:ssr
```

Three new integration tests cover seeded choices, administrator changes, validation, empty presets, saved-size preservation, permission checks and absence of paid calls. They require installed Laravel dependencies. No live provider call is needed for those tests. Production deployment requires running the migration and publishing a matching frontend build; do not reset or reseed existing data. The migration rollback intentionally preserves administrator-managed options, matching the existing master data convention.
