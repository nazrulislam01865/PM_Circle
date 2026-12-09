# Dedicated editorial image credential workflow

Based on Archive 5(3).zip. The previous UI could save an image-only key in the Daily Challenge text pool via guided setup, then assign that same key to images. Generic tests still used the registered text slot, producing a permission-denied text diagnostic even when images worked.

## Workflow
- API Key Management has an explicit Connect image service action, also available from the text setup dialog. Daily Challenge and Career Trends guided choices are labeled as text/review operations.
- Add image API key saves into `editorial_image_api_key` and opens the image picker with the newly created ID selected. No provider request is made just by saving a standby key.
- Existing legacy image-only assignment: use Image setup and keep the recommended move checkbox checked. A successful exact model/size probe moves the same row to the dedicated pool. Secret ciphertext, ID, priority, cap and accounting identity are preserved. A failed provider probe does not change assignment or pool. An existing dedicated assignment tested with the exact same model/size records its latest test outcome separately from assignment.
- The move is blocked if any text default, primary/backup feature assignment, duplicate target-pool name, or unresolved request uses the credential. Recheck inside transaction; bump revision to invalidate stale plans. No automatic bulk reclassification, no name-based guessing.
- Shared keys remain supported: a text-assigned key can also be explicitly selected for images, but the text-pool test is not an image verification. Shared-key rotation tests both operations before replacement. Legacy image-only keys must be moved before rotation or generic text tests. Managed image activation cannot bypass the dedicated picker.
- Image tests use the existing metered, rate-limited provider diagnostic and its response validation. No changes to scheduling, generation prompt, dimensions, or text routing. No new database migration or package. Additional checks are administrator-only.

## Validation
Run in the existing project root, with dependencies installed and an isolated test database:

```
php artisan optimize:clear
node --test tests/Regression/editorialCredentialRoutingAndLayout.test.mjs tests/Regression/guidedAiConnection.test.mjs tests/Regression/dailyChallengeFailureWorkspace.test.mjs
php tests/Regression/ImageModelCatalogueCheck.php
php artisan test --filter=AiWorkspaceTest
php artisan test --filter=DailyChallengeFailureAndImageWorkspaceTest
npm run types:check
npm run build:ssr
```

New PHP feature tests cover a successful legacy move using a real-format synthetic WebP response, protection of text defaults and rejection rollback, and standby creation plus dedicated image activation. Existing feature tests preserved. PHP syntax, TSX transpilation, 14 targeted Node assertions and 45 PHP protocol/dimension assertions verified in the container. Broader AI workspace static test: 12/13, same feature-table assertion fails in the unmodified archive. Full PHP integration and frontend builds require installed dependencies; not run here. Real OpenAI permissions, model access and billing remain external prerequisites.

For production, rebuild assets and deploy by the existing controlled workflow after local validation. Never overwrite production `.env` or storage. No new migration required by this patch. Test the existing image key through the dedicated image connection, not the guided text dialog.
