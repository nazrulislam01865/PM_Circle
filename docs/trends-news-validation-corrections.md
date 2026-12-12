# Trends & News validation corrections

Applies to PMwaypoint_Trends_Exact_Template_Updated.zip / the corresponding exact-template patch. Based on the local test output showing 48 successful template checks, 7 Laravel feature-test failures and 6 TypeScript diagnostics.

## Runtime changes

- `TrendDraftWorkspace.tsx`: remove duplicate `skipped` label, keeping the same display text.
- `CareerTrendSettings.tsx`: use Inertia's existing `setDefaults(form.data)` API after saving the settings instead of the nonexistent `defaults()` method.
- `resumeContactValue.ts`: accept nullable contact fields and a nullable name, preserving the complete generic resume document type and existing cleaning behaviour.

No runtime PHP code, schema, query, AI generation prompt, article sequence, publication safeguard or dependency has been changed by this corrective patch.

## Test changes

- Scheduler: verify that an insufficient-evidence slot records a cancelled/no-publish decision without a generation request, and remains idempotent.
- Catalog: verify the next prompt version is the maximum existing version plus one, preserve every existing prompt, and verify repair is idempotent.
- Gemini: simulate the two independent safety classifications and the diagnostic generation using their actual schemas; verify total metered usage (65 input, 21 output tokens), no editorial draft and three requests.
- Research: expect cancelled/no-publish for insufficient evidence; preserve the list of previously imported article IDs when drafts are private, and verify successful release adds one published article.

The imported demo articles are not deleted and production behavior is not changed just to satisfy older test assertions.

## Verification performed here

- 48/48 standalone article-template checks (temporary mbstring shim for the test environment only; not included in the patch).
- All four changed PHP test files pass PHP lint.
- All three changed TS/TSX files pass syntax and duplicate-property checks using the TypeScript compiler API.
- Isolated strict TypeScript check with the real ResumeDocument type and initialization/merge examples passes. Runtime contact normalization test passes, including null fields and unchanged input.
- Selected Node regression suite: 33 passed, 4 failed; identical failed test names and counts on the prior exact-template archive. These older source-pattern assertions are not addressed by this patch.
- Full Laravel tests and application-wide TypeScript/build verification require installed Composer and npm dependencies, absent in this environment. The seven revised Laravel tests and the entire frontend must be rerun locally before deployment.

## Local verification

From the existing project root, apply the corrective ZIP, then run:

    php artisan optimize:clear
    php tests/Regression/CareerTrendArticleTemplateCheck.php
    php artisan test --filter=CareerTrend
    npm run types:check
    npm run build

Use the existing PHPUnit testing configuration. No new migration is necessary. Do not deploy until the full test and build results are confirmed.
