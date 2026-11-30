# Daily Challenge template and AI Workspace alignment

Base: Archive 5(2).zip. Scope: Daily Challenge only, with backwards-compatible optional label in the existing shared connection dialog.

## Changes
- `resources/js/pages/admin/DailyChallenge.tsx`, `resources/css/pm-daily-challenge-admin.css`: two-column topic and generation template layout, compact multiline instructions, stacked controls at narrow content widths; the original shared admin shell and history pagination are retained.
- `resources/js/components/admin/ai/SettingsShared.tsx`: reusable connection dialog label. Provider profile, model and credential reference come from the central workspace; the reference is a safe display name, never the secret.
- `app/Http/Controllers/Admin/DailyChallenge/WorkspaceController.php`: workspace metadata, effective topic pool, validated normalized topics and tags, real queued test generation with the same saved rules.
- `app/Domain/DailyChallenge/Services/{WorkspaceRules,DailyChallengeGenerationBrief,WorkspaceFallback}.php`: consistent topic pool, template context, pinned timeout, topic/difficulty rules, approved tag enforcement and fallback eligibility.
- `app/Domain/AI/Services/{AiGateway,AiExecutionService}.php`, `app/Domain/AI/Providers/OpenAiResponsesProvider.php`: apply template guidance in real AI requests, enforce structured output and approved tags, use configured generation timeout.
- `app/Domain/DailyChallenge/Services/DailyChallengeSettings.php`, `app/Domain/DailyChallenge/Jobs/QueueDailyChallengeReview.php`, `app/Console/Commands/RecoverDailyChallengeReview.php`, `app/Http/Controllers/Scenario/ScenarioController.php`: review readiness uses its own AI Workspace operation assignment.
- `routes/console.php`: fallback handling for empty topic pool.

Existing allowed-model policy and encrypted credential handling remain unchanged. Test generation is a real metered AI request that creates an unpublished draft. It can preview a topic when all topics are in cooldown; scheduled generation still observes cooldown and fallback. With no custom topics, existing active master-data topics supply the effective pool. Template instructions are editorial guidance, not a replacement for safety, structured output or the scoring schema. No new migration.

## Verification
13 changed/new PHP files passed syntax validation. Both changed TSX files passed syntax transpilation. 18 targeted Node source-level regression tests passed. Chromium representative markup using actual project CSS passed responsive checks at 1440, 1280, 1024, 768 and 390 px. This is not a full rendered Laravel/React app verification. Added two Laravel feature tests with mocked provider HTTP in `tests/Feature/AI/DailyChallengeWorkspaceSettingsTest.php`; they could not run here because Composer/vendor dependencies are missing. Production build and full TypeScript type check also remain unverified; no real provider request was sent.

## Local verification and deployment
Install dependencies, run `npm run types:check`, `npm run build`, `php artisan optimize:clear`, `php artisan test --filter=DailyChallenge`, then restart the existing queue workers using `php artisan queue:restart`. Existing scheduler and editorial/interactive workers must be running. Confirm the prior workspace migration has already been applied. Do not deploy before integration checks pass. In Setup, save content rules and template, use Manage connection to select and test the existing workspace routing, then Test generation and review the unpublished result under Challenges/Run history.
