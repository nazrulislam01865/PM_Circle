# Career Trends: strict saved image dimensions

- The existing shared editorial connection persists the pixel dimensions as `ai_workspace_slots.image_size`. The selected ratio is now sent by the picker and checked against the pixel dimensions before the metered connection test. Old API clients sending only an exact size remain compatible; the ratio is derived from that size.
- `Test & save connection` verifies the exact dimensions on the selected model before saving. Changing a field alone does not activate it. Unsupported ratios/sizes are rejected, not rounded or silently replaced. The settings picker displays the saved size.
- The cover worker reads the saved model and dimensions together when it starts. Career Trends adds the explicit canvas dimensions and reduced ratio to the existing report-aware, diversity-guided image prompt. Both image API routes pass through the exact saved size. The returned WebP dimensions are checked before storage; there is no image resampling or crop. Failed dimensions are not attached and paid usage remains accounted for. Run history records requested and returned dimensions and the selected composition direction.
- The public generated listing images use their intrinsic ratio, and the 400px report detail area remains non-cropping (`contain`). The full original image is visible, with neutral space when required. Existing images are not regenerated automatically. A settings change applies to subsequent image jobs when they start; in-flight paid jobs finish using their captured size. Daily Challenge continues to use the same shared connection.
- No database migrations or dependency changes. No extra AI request beyond existing connection verification and image generation.

## Verification

```sh
php tests/Regression/EditorialImageStrictDimensionsCheck.php
php tests/Regression/ImageModelCatalogueCheck.php
php tests/Regression/EditorialImageRatioCheck.php
php tests/Regression/CareerTrendCoverPromptCheck.php
node --test tests/Regression/editorialImageStrictDimensions.test.mjs tests/Regression/editorialImageRatioMasterData.test.mjs tests/Regression/careerTrendCoverComposition.test.mjs tests/Regression/careerTrendCoverAndImmediateRow.test.mjs
php artisan test --filter=EditorialImageRatioMasterDataTest
```

After deployment/rebuilding assets and restarting queue workers, test and save the desired model, ratio and dimensions. Generate a new Career Trends draft. Inspect the image run history, confirm requested/returned dimensions match, and confirm the complete image is visible on the listing and report detail page. The live provider and full framework integration must be tested in the installed environment.
