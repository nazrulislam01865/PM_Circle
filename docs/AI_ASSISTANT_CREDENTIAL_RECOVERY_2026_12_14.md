# Assistant API credential recovery

Base: PMwaypoint-assistant-model-management.zip (previous assistant model management update).

## Root cause

The Resume and Interview basic settings called the advanced route credential filter and then additionally filtered out every row whose last credential diagnostic was not OPERATION_VERIFIED. Consequently an enabled, provider-compatible key that previously failed on a model, was rate limited or had never been tested disappeared from the dropdown. The model change handler also cleared explicit key assignments when the filtered list did not contain the key, silently changing the draft to the default service key. The separate inline Course AI connection picker already listed failed keys, but restricted the visible keys to the exact selected provider profile and only offered candidate verification when the last key diagnostic was ineligible.

## Changes

- Use a shared candidate filter for the assistant basic settings and advanced primary routing: saved registry key, enabled, active provider, compatible operation slot and selected model's provider/capability. Health affects the label and save readiness, not whether a compatible key can be selected.
- Keep explicit assignments when changing models; incompatible assignments are displayed as such and require an intentional replacement. No automatic fallback from explicit to default.
- In Resume and Interview settings, Test selected key & model calls the existing credential diagnostic endpoint with the selected operation and model. The shared analysis/writing group uses one generic capability test for its shared key/model. Refresh credential metadata without resetting unsaved form values. Save validation continues to require a verified explicit key for changed connections; an attempted failed candidate test also prevents saving that selection in the basic form.
- In inline Course AI settings, show compatible keys from active profiles of the same adapter, bind the exact selected key's provider profile, and allow verifying the key with a changed model even if its prior diagnostic was successful. Course Starting Point remains independently configurable via the existing API Key Management / feature routing controls.
- Keep image-only credentials, dedicated extraction isolation, disabled keys, disabled providers, approved model/pricing requirements, backend route validation, rate limits, provider cooldown, unknown-outcome protections and budgets intact. No automatic paid tests on page load, dropdown changes or save. Existing saved-operation test remains separate from the capability probe.
- No schema change, dependency or new endpoint. No changes to AI requests, billing, prompts or runtime provider routing.

## Verification

New executable candidate-filter regression checks and static integration checks: 4 passed. Previous assistant model management static checks: 3 passed. Existing shared connection static test still fails on its Career Trends markup assertion, whose source is unchanged and whose expected pattern is already absent in the previous archive. TypeScript syntax/transpilation checks on four modified frontend files and strict standalone type checking of the new pure helper passed. PHP syntax check passed. Added a Laravel integration regression to AssistantModelManagementTest for candidate visibility, rejected unverified saves and targeted recovery across all three modules; it was not executed because Composer dependencies and PHP database extensions are unavailable. Production build, full TypeScript project typecheck, live provider and browser tests are not verified.

## Apply

Extract the changed-files patch over the previous model-management version. Run `php artisan optimize:clear`, `php artisan test --filter=AssistantModelManagementTest`, `npm run types:check`, `npm run build`. Run the frontend regressions with `node --experimental-strip-types --test tests/Regression/assistantCredentialRecovery.test.mjs tests/Regression/assistantModelManagement.test.mjs` (recent Node supports type stripping by default). No migration is needed. Then select an approved model and a named compatible key, test the selected pair, save and test the saved operation. An actual provider model denial or cooldown must still be resolved with the provider; the UI change does not claim to make an unavailable model accessible.
