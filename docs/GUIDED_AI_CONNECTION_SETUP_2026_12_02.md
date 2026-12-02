# Guided AI connection setup — 2 December 2026

## User workflow

1. In AI Management, review Usage & limits and approved model pricing. Open Connect AI → API keys → Connect AI service.
2. Enter a connection name, choose an active provider, paste the API key and select the AI modules that should use it. Existing approved priced models are retained. Optionally select an approved priced model for missing, incompatible or unpriced feature models; Course and Daily Challenge retain their required GPT-5 Nano model.
3. Click Test & connect. The application prepares encrypted standby credentials, then runs a small metered capability test for each distinct internal credential/model pair. The final request assigns the tested credentials to only the selected operations in a single transaction. No default slot is replaced and no feature is automatically enabled.
4. Review feature settings and run available feature-level diagnostics before enabling production usage. Credential diagnostics are model-access checks, not end-to-end document processing, moderation, or content generation tests.

OpenAI supports the six modules, except that Career Trends must currently use OpenAI to be selected. Gemini is available when Career Trends already uses Gemini. Provider switching and Anthropic backup configuration remain in their existing settings screens; the guided workflow does not change the provider of an existing feature. Resume extraction and Daily Challenge retain dedicated credential pools; a single pasted key may be stored in multiple encrypted registry rows when those services are selected. Existing backup routes, quotas, enablement, prompts, default keys, and user credits are preserved.

The normal saved connections table shows feature names, default connections and backup assignments. Routing target, pool and priority are under Technical details. Advanced key management retains the existing manual standby creation and edit/rotation tools. Existing registry keys can be tested and activated in one action. A recent successful check is reused; otherwise the server tests the key before switching the default. Manual default activation remains distinct from feature-specific guided assignment.

## Reliability and security

- The setup uses the existing AI registry, provider policies, encryption, accounting, rate limiting, audit logging, model allowlist and feature route writer. No new database tables, migrations or dependencies are needed.
- The plan stores only non-secret metadata in the configured cache, with a 30-minute TTL, an actor-bound random token and a lock. Tests reuse successful checks less than 15 minutes old and reject rotated/disabled keys. Server-side checks remain authoritative. Tests run sequentially, avoiding a long single HTTP request. The final assignment checks the expected previous routes and models and is transactional. No paid provider call is made inside the final database transaction.
- A failed diagnostic leaves the existing feature routes untouched. Retry from the same dialog; if cancelled or expired, the newly saved keys remain on standby. Existing advanced key management can manage those records. An unresolved provider outcome is not retried by the diagnostic service. A failed setup may still incur metered charges for successfully completed tests.
- The selection dialog does not preselect all features, avoiding inadvertent replacement of existing feature-specific connections. A service-specific entry link may preselect its corresponding module.

## Changed files

- `app/Domain/AI/Services/AiGuidedConnection.php`: validated multi-module plan, encrypted credential preparation, diagnostics and atomic routing.
- `app/Domain/AI/Services/AiWorkspaceCredentials.php`: return saved registry ID, optional approved diagnostic target, friendly assignment metadata, test-and-activate.
- `app/Domain/AI/Services/AiCredentialDiagnostic.php`: optional trusted internal operation/model target; existing metering unchanged.
- `app/Http/Controllers/Admin/AI/AiWorkspaceController.php`, `routes/web.php`, `app/Providers/AppServiceProvider.php`: authorized JSON workflow and existing diagnostic throttling.
- `resources/js/components/admin/ai/GuidedConnectionFields.tsx`, `resources/js/pages/admin/AiWorkspace.tsx`: guided dialog and saved connection list.
- `resources/js/components/admin/ai/ManagementNavigation.tsx`, `resources/js/pages/admin/AiManagementHub.tsx`: updated in-app guidance.
- `tests/Feature/AI/GuidedAiConnectionTest.php`, `tests/Regression/guidedAiConnection.test.mjs`: targeted integration and source regression coverage.

## Verification and deployment

Selected Node source regression suite: 45 of 47 checks passed. Baseline on the previous archive: 41 of 43 passed; the same two failures concern legacy Daily Challenge form assertions. PHP lint and TS/TSX syntax transpilation passed for changed files. Laravel integration tests, full TypeScript type-checking and production build could not run successfully without installed Composer and npm dependencies. No live provider or browser test was performed. The new Laravel feature tests must be run against the test database before deployment.

Run locally with supported Node 22.18+ and PHP 8.4, preserve `.env`, `.git` and persistent storage:

```sh
composer install
npm ci
php artisan test --filter=GuidedAiConnectionTest
npm run types:check
npm run build
php artisan optimize:clear
```

No new migration. Do not run demo seeders. Rebuild frontend assets before deployment. If deploying to a running queue environment, restart the existing queue workers through the normal release procedure. Clear any previous setup plans before retrying after a deployment/cache reset. Use the normal production rollback procedure if needed.
