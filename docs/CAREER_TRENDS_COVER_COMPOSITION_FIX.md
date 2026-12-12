# Career Trends cover composition and setup simplification

Based on Archive 7.zip. Scope: Career Trends only.

- Public report hero: 400px high, width 100%, centered `object-fit: contain`. The complete image is visible; neutral unused space is expected when aspect ratios differ. Listing thumbnails and inline article illustrations retain their existing behavior.
- Cover prompts use the final report title, summary and bounded Markdown excerpt, plus saved administrator image guidance. For published-report recovery the current article body is used. No extra AI calls are introduced.
- The builder reads up to five other recent ready/running Career Trends covers. It excludes their recorded composition directions from an eight-direction pool and supplies their report context to the image provider. Direction is recorded in existing `ai_requests.generation_diagnostics` for trend image requests; legacy records without a direction still provide report context. This is prompt-level diversity, not pixel similarity detection or a guarantee of unique provider output. Simultaneous jobs may select the same direction before either has recorded it.
- The existing shared image job, selected model/credential, dimensions, budget accounting, storage, publication checks and Daily Challenge prompt remain intact. No schema changes or new packages.
- Removed the Advanced AI integration & fallback disclosure. The existing saved provider and central fallback routing are preserved; renamed the setup tab to AI & images.
- Existing images are not regenerated; new prompt applies to future image generation (including eligible recovery jobs).

## Verification

- PHP application syntax: 416/416 files passed.
- Cover prompt standalone checks: 34/34 passed, including 24 sequential diversity checks.
- Cover composition/delivery/immediate-row static regressions: 6/6 passed.
- Existing research/evidence, generation, safety checks: 39, 29, 19 passed respectively.
- Updated settings TSX transpilation syntax: no diagnostics.
- Two additional older regression suites: 3/6 passed, 3 pre-existing failures reproduced on untouched Archive 7.zip (outdated assertions on typed admission call, default cover setting, and former direct dispatch path).
- Full Laravel DB integration tests, full frontend build and live image generation not run in this environment (vendor/node_modules unavailable; no configured provider or test DB).

## Apply

From existing project root, unzip the changed-files patch. Run `php artisan optimize:clear`, `npm run build`, `php artisan queue:restart`. Restart any long-lived worker via the project's existing process manager if needed. Keep existing storage and database intact. Full archive excludes stale compiled frontend assets and private runtime session/cache/diagnostic files. Generated images from the input are retained.

Local regression: `php tests/Regression/CareerTrendCoverPromptCheck.php` and `node --test tests/Regression/careerTrendCoverComposition.test.mjs tests/Regression/careerTrendCoverAndImmediateRow.test.mjs`.
