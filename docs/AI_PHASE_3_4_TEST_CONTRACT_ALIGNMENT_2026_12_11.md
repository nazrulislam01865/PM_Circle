# Phase 3/4 integration test contract alignment

The supplied local result reported 83 tests with 5 failures and 120 tests with 27 failures and 3 errors. The first two failures in the 83-test suite are missing from the supplied log. The 30 editorial problems shown are Daily Challenge tests, not Career Trend tests. This patch aligns test fixtures with the existing source contracts. It does not change application runtime behavior or bypass any safety, publishing, retry, admission, or credit check.

Confirmed by source inspection:
- Daily Challenge already used Responses-based independent safety before phase 3/4. Mocking `/moderations` no longer represents the actual route. Use complete metered Responses fixtures and prohibit unmatched external calls. Assert the dedicated credential, input/generation/output sequence, failure before generation, and malformed output rejection before screening.
- The default template requires 3-5 rubric criteria totaling 10, and approved tags. Positive fixtures now use three distinct criteria totaling 10 and allowed tags. Negative rubric fixtures still fail the required sum.
- Corrective requests have a persisted retry_at. Tests assert that early execution does not call the provider, then advance the test clock to the actual due time.
- Legacy manually inserted AI requests must have provider budget allocations before execution. Provide the missing synthetic budget hold in the test, not in production code.
- Recovery tests now mock the metered diagnostic and explicitly choose the legacy schedule when testing tomorrow preparation and recovery beyond the ordinary workspace retry cap. Manual retry fixtures are old enough for the enforced countdown. The time-travel tests have a price effective at their simulated date.
- Failed test drafts belong in the Failed list. Manual AI draft generation uses the same protective rate limit as test generation. Notification assertions match the current safe wording.
- For resume/profile tests, the synthetic authenticated user is refreshed after DB writes so a subsequent simulated HTTP request does not reuse relations loaded before the write. Production controllers are unchanged; DB persistence and privacy assertions remain.

No migrations, frontend changes, queue configuration changes, or live provider calls are required by this patch. Apply over the delivered Phase 3/4 source. Full PHPUnit tests were not executable in the supplied runtime (Composer vendor tree and required PHP extensions missing). PHP lint and existing standalone policy checks were run. These fixture corrections are candidates for local acceptance, not a guarantee that all listed failures are resolved. Investigate any remaining runtime failures using their exact test names and first assertion messages; do not remove safeguards to obtain a green suite.

Run against an isolated test DB:

    php artisan optimize:clear
    vendor/bin/phpunit -c phpunit.phase12.xml --filter='DailyChallengeModerationProviderTest|DailyChallengeAiTest|DailyChallengeRecoveryTest|DailyChallengeReleaseScheduleTest|DailyChallengeWorkspaceSettingsTest|DailyChallengeWorkspacePolishTest|DailyChallengeFailureAndImageWorkspaceTest'
    vendor/bin/phpunit -c phpunit.phase12.xml --filter='ResumeAssistantBuilderTest|ProfileEditorPrototypeTest'
    vendor/bin/phpunit -c phpunit.phase12.xml --filter='AiHttpCooldownTest|AiGatewayIntegrityTest|LessonAiAssistantTest|NanoCourseSafetyTest|InterviewAiReviewTest|Resume'
    vendor/bin/phpunit -c phpunit.phase12.xml --filter='CareerTrend|DailyChallenge'
