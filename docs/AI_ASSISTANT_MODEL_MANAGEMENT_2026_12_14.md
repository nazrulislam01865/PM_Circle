# AI assistant model management — 14 December 2026

## Root cause
API Key Management showed encrypted credential metadata and assigned feature names, but not each saved model or a direct way to change it. Changing a model registry entry does not update existing feature assignments. Course, resume and interview operations use independently stored routes and model settings.

## Use
Open Admin > AI Management > Connect AI > API keys. In the Used for column, each assigned course/resume/interview operation shows its current model and Change model. Choose an enabled compatible model of the same provider with an approved price, test it with the displayed credential, then Save changes. The model-only dialog covers lesson_ai_assistant, course_starting_point, resume_analyze, resume_rewrite, resume_extract and interview_answer_review. Extraction remains in the dedicated credential slot. Other AI operations retain their existing advanced routing editors.

If `gpt-6-luna` is not available in the dropdown, open Models & prices, register its exact identifier under OpenAI with Text generation capability, activate it and set confirmed provider pricing. An image-only registration is not enough. No model or price is silently created or assumed by this update. Actual API availability depends on the account and must be verified through the test. A capability test is not a full assistant workflow test. Test saved feature behavior separately. The generic key diagnostic is not a guarantee of every assigned operation's health.

The model-only dialog preserves the primary credential assignment, feature enablement, output limits, prompts, membership, credits, budget and existing backup settings. A backup that is incompatible with the new model must be resolved explicitly in Advanced feature routing (not silently replaced). Existing protected permissions apply. The save uses existing optimistic checks for model, credential and enabled state. No paid calls are made by page rendering or saving; tests are explicitly initiated and use the existing metered diagnostic with its rate limits and unknown-outcome protections.

## Files
- `app/Http/Controllers/Admin/AI/AiWorkspaceController.php`: scoped assistant model data on API keys; explicit environment target testing; adapter guard.
- `app/Domain/AI/Services/AiFeatureRouting.php`: course operation names for existing validation errors.
- `routes/application.php`: include course-assistant in the existing assistant-settings save route.
- `resources/js/pages/admin/AiWorkspace.tsx`: current model display and direct model-only dialog.
- `resources/css/pm-ai-workspace.css`: scoped model display styles.
- `tests/Feature/AI/AssistantModelManagementTest.php`: six model assignments, stale updates, permission checks and targeted test.
- `tests/Regression/assistantModelManagement.test.mjs`: source-contract regression assertions.

## Verification and deployment
PHP lint and TSX parsing passed. New static tests: 3/3. Existing selected static regression tests: 15/20 in both original and updated source (same five pre-existing failures). Isolated provider policy test: 225 assertions passed. Laravel feature tests, full type checking, actual browser and production build not executed because dependencies and PHP DB extensions are unavailable here. No live provider test was performed. No migration or dependency change.

Apply changed files on top of Archive 2(3).zip, then run:

```sh
php artisan optimize:clear
php artisan test --filter=AssistantModelManagementTest
php artisan test --filter=AssistantBasicSettingsTest
npm run types:check
npm run build
```

Build before using the full source ZIP: stale compiled assets and generated Laravel cache files are excluded. On deployment restart queue workers through the established deployment procedure if they are long-running. Verify each feature using the saved connection. No live DB or environment file was modified.
