# Course summary and Post Check AI retirement

- Course cover is top-aligned in the shared detail layout. Course summary is limited to 500 characters at validation and import boundaries, with an editor counter. The card still clamps to four lines. Existing full descriptions remain available in About the course.
- The data migration shortens old summaries and preserves their original material in the full overview, appending it if necessary. A combined legacy overview may exceed the normal editor limit and can be shortened by an administrator without losing source attribution.
- Post Check AI is retired: ordinary validated contributions publish without AI checking; anonymous posts and previously held content remain subject to manual review. Manual moderation, reports, historical check records and inert job compatibility classes are preserved. Historical credentials are disabled and disconnected, not erased.
- Daily Challenge OpenAI generation and evaluation use the selected operation credential for Responses and both moderation calls. The assigned generation credential is used for generation preflight. Other OpenAI operations use their own selected credentials; non-OpenAI operations requiring OpenAI moderation use the general OpenAI credential. The selected OpenAI project must permit moderation requests. No raw key is exposed to frontend.

## Deployment
Back up the database and storage and gracefully stop existing queue workers via the process manager. Replace source as a complete release (do not merely overlay: removed source files must not remain). Preserve .env, APP_KEY, storage and the existing public storage link. Install dependencies if needed, run npm run types:check, npm run build, php artisan optimize:clear, php artisan migrate, php artisan optimize:clear, and resume workers with the existing process manager. The data migration is intentionally not automatically reversible; use the pre-deploy backup for a complete reversal. Do not run migrate:fresh. Verify daily generation/evaluation with the assigned credential before production use. Compiled frontend files and runtime caches/logs are excluded. No deployment performed.

## Verification
PHP syntax: 620 files passed. TS/TSX syntax: 749 files passed before final sidebar badge removal. Targeted source regressions: 87 of 91 passed, four failures reproduced on original archive. Standalone import mapping: 8 of 8 passed. Full Laravel feature tests, real migration execution, live AI, TypeScript type check, production build and actual browser rendering not verified (dependencies unavailable).

## Source manifest

### Removed
- `app/Console/Commands/TestPostModeration.php`
- `app/Domain/AI/Services/CommunitySafetySignals.php`
- `app/Domain/AI/Services/FeedModerationSettings.php`
- `app/Domain/AI/Services/OmniPostModerationService.php`
- `app/Domain/AI/Services/PostCheckBudget.php`
- `app/Domain/AI/Services/PostContentCheckService.php`
- `app/Domain/Community/Services/PostCheckQueue.php`
- `resources/js/pages/admin/FeedModerationAiSettings.tsx`
- `resources/js/routes/admin/ai/feed-moderation/index.ts`
- `tests/Feature/Community/CommunitySafetyPolicyTest.php`
- `tests/Feature/Community/PostOmniModerationTest.php`

### Changed
- `app/Console/Commands/CheckDailyChallengeAi.php`
- `app/Domain/AI/Jobs/CheckCommunityComment.php`
- `app/Domain/AI/Jobs/CheckCommunityPost.php`
- `app/Domain/AI/Providers/AnthropicMessagesProvider.php`
- `app/Domain/AI/Providers/GeminiTrendProvider.php`
- `app/Domain/AI/Providers/OpenAiResponsesProvider.php`
- `app/Domain/AI/Services/AiBudgetService.php`
- `app/Domain/AI/Services/AiCredentialDiagnostic.php`
- `app/Domain/AI/Services/AiEditorialService.php`
- `app/Domain/AI/Services/AiFeatureRouting.php`
- `app/Domain/AI/Services/AiRuntimeSettings.php`
- `app/Domain/AI/Services/AiWorkspaceCredentials.php`
- `app/Domain/AI/Services/FeatureConnectionStatus.php`
- `app/Domain/AI/Services/TrendAiConnection.php`
- `app/Domain/Community/Actions/PublishPost.php`
- `app/Domain/Community/Services/PostCheckPolicy.php`
- `app/Domain/DailyChallenge/Services/DailyChallengeModerationProbe.php`
- `app/Http/Controllers/Admin/AI/AiWorkspaceController.php`
- `app/Http/Controllers/Admin/AI/FeatureSettingsController.php`
- `app/Http/Controllers/Admin/DailyChallenge/DailyChallengeController.php`
- `app/Http/Controllers/Admin/DailyChallenge/WorkspaceController.php`
- `app/Http/Controllers/Community/PostController.php`
- `app/Http/Controllers/Community/PostInteractionController.php`
- `app/Http/Controllers/Community/PostManagementController.php`
- `app/Http/Requests/Admin/SaveLearningCourseRequest.php`
- `app/Jobs/CheckLessonContribution.php`
- `app/Models/LearningCourse.php`
- `app/Services/Learning/LessonInteractions.php`
- `app/Support/Home/HomeAiFeaturesContent.php`
- `app/Support/Home/HomepagePresentation.php`
- `config/home-ai-features.php`
- `config/homepage-v2.php`
- `config/pm-ai.php`
- `resources/css/pm-learning-course-detail.css`
- `resources/js/actions/App/Http/Controllers/Admin/AI/FeatureSettingsController.ts`
- `resources/js/actions/App/Http/Controllers/Community/PostInteractionController.ts`
- `resources/js/actions/App/Http/Controllers/Community/PostManagementController.ts`
- `resources/js/components/admin/ai/SettingsShared.tsx`
- `resources/js/components/community/CommentComposer.tsx`
- `resources/js/components/community/PostCheckCard.tsx`
- `resources/js/components/community/PostComposerDialog.tsx`
- `resources/js/components/dashboard/DashboardComposer.tsx`
- `resources/js/components/dashboard/DashboardFeed.tsx`
- `resources/js/components/dashboard/memberSidebarNavigation.ts`
- `resources/js/components/learning/LessonCommunityPanels.tsx`
- `resources/js/data/explore-ai.ts`
- `resources/js/hooks/community/usePostCheckFeed.ts`
- `resources/js/layouts/admin/AdminLayout.tsx`
- `resources/js/pages/account/Dashboard.tsx`
- `resources/js/pages/admin/AiWorkspace.tsx`
- `resources/js/pages/admin/LearningCourseEditor.tsx`
- `resources/js/pages/admin/LearningCourseImport.tsx`
- `resources/js/pages/admin/PostModeration.tsx`
- `resources/js/pages/community/PostShow.tsx`
- `resources/js/pages/learning/Lesson.tsx`
- `resources/js/routes/admin/ai/index.ts`
- `resources/js/routes/posts/comments/index.ts`
- `resources/js/routes/posts/index.ts`
- `routes/web.php`
- `tests/Feature/AI/DailyChallengeGenerationGuidanceTest.php`
- `tests/Feature/AI/DailyChallengeModerationProviderTest.php`
- `tests/Feature/AI/DailyChallengeRecoveryTest.php`
- `tests/Feature/AI/DailyChallengeWorkspaceSettingsTest.php`
- `tests/Feature/AI/FeatureSettingsTest.php`
- `tests/Feature/AI/WorkspaceConnectionSelectionTest.php`
- `tests/Feature/Community/PostAiCheckerTest.php`
- `tests/Feature/Learning/LessonInteractionsTest.php`
- `tests/Regression/adminAiDiagnostics.test.mjs`
- `tests/Regression/aiProfileSynchronization.test.mjs`
- `tests/Regression/aiWorkspace.test.mjs`
- `tests/Regression/exploreAiPage.test.mjs`
- `tests/Regression/featureAiSettings.test.mjs`
- `tests/Regression/homeAiBenefits.test.mjs`
- `tests/Regression/sharedAiConnection.test.mjs`
- `tests/Regression/sidebarCourseCommentFeedback.test.mjs`

### Added
- `database/migrations/2026_11_30_000102_limit_course_summaries_and_retire_post_check_ai.php`
- `tests/Regression/courseSummaryPostCheckRetirement.test.mjs`
