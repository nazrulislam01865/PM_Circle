# Phase 3-4 integration follow-up

Baseline: Archive 4(2).zip. The user's latest logs report 117/121 passing editorial tests and 21/22 passing Resume/Profile tests (the 84-test Daily Challenge run overlaps the editorial run).

## Changes

- ProfileEditorSaveService and the basic ProfileController update path read the current owned profile through the HasOne relationship, rather than trusting a previously cached model/null. After saving, synchronize the loaded relation. Existing member-update transaction/owner row locking, unique constraint and structured-record behavior are preserved. This is a production correction, not just a fixture change.
- Both audited recovery commands accept a positive integer actor ID from programmatic Artisan invocations as well as a digit-only CLI string. Existing active/verified/admin/permission checks and recovery bounds are unchanged. Invalid IDs still fail before the probe.
- The Daily Challenge workspace test now expects TOPIC_COOLDOWN for an occupied topic on the same day, confirms that no new request or provider call was made, and tests scheduled generation on an eligible weekday outside the reserved seven-day window. Production cooldown is not modified.
- Recovery tests assert the actual diagnostic request count; the budget rollback test allows the metered probe but not a full generation hold, and checks the expected admission error. New tests exercise stale profile relations and invalid recovery actor IDs.

## Verification

Seven modified PHP files passed php -l. Eight standalone regression scripts exited zero: AiPhase34OptimizationCheck (14), ProviderSafetySmoke (23), AiCentralPhase12PolicyCheck (17), AiHttpPolicyCheck (13), DailyChallengeTemplateCheck (41), CareerTrendGenerationCheck (33), CareerTrendEvidenceCheck (40), SharedAssistantAllowanceCheck (21). Some standalone scripts include their own ASCII-only compatibility shims for missing mbstring. No new application dependencies or shims were added. No Laravel integration test was executed in this environment (vendor and required PHP extensions unavailable).

## Local application

From existing PM_Circle project root, apply the patch and clear caches. Confirm phpunit.phase12.xml points to the isolated pmwaypoint_phase12_test database, never production. Run:

```sh
php artisan optimize:clear
vendor/bin/phpunit -c phpunit.phase12.xml --filter='DailyChallengeRecoveryTest|DailyChallengeWorkspaceSettingsTest|ProfileEditorPrototypeTest'
vendor/bin/phpunit -c phpunit.phase12.xml --filter='CareerTrend|DailyChallenge|ResumeAssistantBuilderTest|ProfileEditorPrototypeTest'
vendor/bin/phpunit -c phpunit.phase12.xml --filter='AiHttpCooldownTest|AiGatewayIntegrityTest|LessonAiAssistantTest|NanoCourseSafetyTest|InterviewAiReviewTest|Resume'
```

No migration, AI settings changes, frontend rebuild, live API requests or new queue topology are required for this correction. Production deployment is not approved until integration and staging acceptance checks pass. Do not remove the unique constraint, clear real cooldowns, reset production data or run recovery commands on real drafts just to satisfy these tests.
