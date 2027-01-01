<?php

use App\Http\Controllers\Account\AccountFeatureController;
use App\Http\Controllers\Account\ActivityLogController;
use App\Http\Controllers\Account\NotificationController;
use App\Http\Controllers\Account\ResumeAssistantController;
use App\Http\Controllers\Account\SavedPostsController;
use App\Http\Controllers\Account\SupportController;
use App\Http\Controllers\Admin\AchievementBadgeController;
use App\Http\Controllers\Admin\ActivityAuditController;
use App\Http\Controllers\Admin\AI\AiCreditAdminController;
use App\Http\Controllers\Admin\AI\AiEditorialController;
use App\Http\Controllers\Admin\AI\AiManagementController;
use App\Http\Controllers\Admin\AI\AiQuotaAdminController;
use App\Http\Controllers\Admin\AI\AiUsageDashboardController;
use App\Http\Controllers\Admin\AI\AiWorkspaceController;
use App\Http\Controllers\Admin\AI\CareerTrendSettingsController;
use App\Http\Controllers\Admin\AI\CareerTrendWorkspaceController;
use App\Http\Controllers\Admin\AI\FeatureSettingsController;
use App\Http\Controllers\Admin\AI\MemberPeriodLimitController;
use App\Http\Controllers\Admin\AiCourses\AiCourseDraftController;
use App\Http\Controllers\Admin\AiCourses\AiCourseCoverController;
use App\Http\Controllers\Admin\AiCourses\AiCourseEditController;
use App\Http\Controllers\Admin\AiCourses\AiCourseMediaController;
use App\Http\Controllers\Admin\AiCourses\AiCourseGenerationController;
use App\Http\Controllers\Admin\AiCourses\AiCourseLessonController;
use App\Http\Controllers\Admin\AiCourses\AiCoursePagesController;
use App\Http\Controllers\Admin\AiCourses\AiCourseReleaseController;
use App\Http\Controllers\Admin\ComingSoonController;
use App\Http\Controllers\Admin\CommunityEventController;
use App\Http\Controllers\Admin\DailyChallenge\DailyChallengeController;
use App\Http\Controllers\Admin\DailyChallenge\WorkspaceController;
use App\Http\Controllers\Admin\DashboardController as AdminDashboardController;
use App\Http\Controllers\Admin\HomepageController;
use App\Http\Controllers\Admin\InterviewCatalogController;
use App\Http\Controllers\Admin\LearningCatalogSettingsController;
use App\Http\Controllers\Admin\LearningCourseContentController;
use App\Http\Controllers\Admin\LearningCourseController;
use App\Http\Controllers\Admin\LearningCourseImportController;
use App\Http\Controllers\Admin\LearningCourseReviewController;
use App\Http\Controllers\Admin\LearningCourseUpdateController;
use App\Http\Controllers\Admin\LegalPageController;
use App\Http\Controllers\Admin\MasterDataController;
use App\Http\Controllers\Admin\MemberAccessController;
use App\Http\Controllers\Admin\MembershipAdministrationController;
use App\Http\Controllers\Admin\MembershipValidityController;
use App\Http\Controllers\Admin\PlanCatalogController;
use App\Http\Controllers\Admin\ModuleAccessController;
use App\Http\Controllers\Admin\ModuleControlController;
use App\Http\Controllers\Admin\NewsletterController;
use App\Http\Controllers\Admin\PageVisibilityController;
use App\Http\Controllers\Admin\PmpExamBankController;
use App\Http\Controllers\Admin\PmpPublicPageController as AdminPmpPublicPageController;
use App\Http\Controllers\Admin\PostModerationController;
use App\Http\Controllers\Admin\ProfileRewardSettingsController;
use App\Http\Controllers\Admin\PublicPageController;
use App\Http\Controllers\Admin\ReactionIconController;
use App\Http\Controllers\Admin\ResumeTemplateController;
use App\Http\Controllers\Admin\SiteBrandingController;
use App\Http\Controllers\Admin\SiteFooterController;
use App\Http\Controllers\Admin\StaffAccessController;
use App\Http\Controllers\Admin\TrendReportController;
use App\Http\Controllers\AI\AiConversationController;
use App\Http\Controllers\AI\AiRequestController;
use App\Http\Controllers\AI\AiResumeDraftController;
use App\Http\Controllers\AI\AiWalletController;
use App\Http\Controllers\AI\LessonAiSessionController;
use App\Http\Controllers\Auth\EmailVerificationCodeController;
use App\Http\Controllers\Auth\GoogleMemberAuthController;
use App\Http\Controllers\Auth\MemberLoginCodeController;
use App\Http\Controllers\Auth\MobileVerificationController;
use App\Http\Controllers\Billing\AiCreditCheckoutController;
use App\Http\Controllers\Billing\PaymentCheckoutController;
use App\Http\Controllers\Billing\TemporaryMembershipController;
use App\Http\Controllers\Community\ConversationControlController;
use App\Http\Controllers\Community\PostController;
use App\Http\Controllers\Community\PostInteractionController;
use App\Http\Controllers\Community\PostManagementController;
use App\Http\Controllers\Community\PostPollController;
use App\Http\Controllers\Dashboard\DashboardController;
use App\Http\Controllers\Exam\PmpAiUsageController;
use App\Http\Controllers\Exam\PmpExamController;
use App\Http\Controllers\Exam\PmpQuestionChatController;
use App\Http\Controllers\Exam\ScrumSimulatorController;
use App\Http\Controllers\Interview\InterviewController;
use App\Http\Controllers\Learning\CourseEditorMediaController;
use App\Http\Controllers\Learning\CourseLearningController;
use App\Http\Controllers\Learning\CoursePracticeController;
use App\Http\Controllers\Learning\CourseResourceController;
use App\Http\Controllers\Learning\CourseReviewController;
use App\Http\Controllers\Learning\DemoCourseController;
use App\Http\Controllers\Learning\LearningController;
use App\Http\Controllers\Members\MemberDirectoryController;
use App\Http\Controllers\Onboarding\OnboardingController;
use App\Http\Controllers\PublicSite\ContactController;
use App\Http\Controllers\PublicSite\ContentPagesController;
use App\Http\Controllers\PublicSite\DiscoverPmController;
use App\Http\Controllers\PublicSite\EventPreviewController;
use App\Http\Controllers\PublicSite\GrowthSearchController;
use App\Http\Controllers\PublicSite\HomeController;
use App\Http\Controllers\PublicSite\InsightInteractionController;
use App\Http\Controllers\PublicSite\NewsroomInteractionController;
use App\Http\Controllers\PublicSite\PmpPublicPageController;
use App\Http\Controllers\PublicSite\PurchaseGuideController;
use App\Http\Controllers\PublicSite\SimulatorPreviewController;
use App\Http\Controllers\Scenario\ScenarioController;
use App\Http\Controllers\Scenario\ScenarioReactionController;
use App\Http\Controllers\Settings\ProfileController as SettingsProfileController;
use App\Http\Middleware\EnforceModuleAccess;
use App\Http\Middleware\FeedPerformanceTiming;
use App\Http\Middleware\SyncProfileCompletionReward;
use App\Support\Admin\PublicPageContent;
use App\Support\ApplicationPath;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Route;
use Inertia\Inertia;
use Laravel\Fortify\Http\Controllers\AuthenticatedSessionController;

// Admin credentials are accepted only by this separate Fortify login endpoint.
// It uses Fortify's existing throttling, session regeneration, and 2FA pipeline.
Route::middleware('guest:web')->group(function (): void {
    Route::get('/'.ApplicationPath::ADMIN_PREFIX.'/login', fn () => Inertia::render('auth/admin-login'))->name('admin.login');
    Route::post('/'.ApplicationPath::ADMIN_PREFIX.'/login', [AuthenticatedSessionController::class, 'store'])
        ->middleware('throttle:login')->name('admin.login.store');
});
Route::post('/'.ApplicationPath::ADMIN_PREFIX.'/logout', [AuthenticatedSessionController::class, 'destroy'])
    ->middleware(['auth', 'pm.admin'])->name('admin.logout');

// Only the transport path changes. All admin route names and middleware stay the same.
Route::get('/'.ApplicationPath::ADMIN_PREFIX, fn () => redirect()->route('admin.dashboard'));

// Administration is isolated from public/member areas and authorized on every request.
Route::middleware(['auth', 'pm.admin', 'verified'])->prefix(ApplicationPath::ADMIN_PREFIX)->name('admin.')->group(function (): void {
    Route::get('/dashboard', AdminDashboardController::class)->name('dashboard');
    Route::get('/resume-templates/{template}/assets/{asset}', [ResumeTemplateController::class, 'asset'])->where('template', 'custom-[a-f0-9]{24}')->whereIn('asset', ['thumbnail', 'sample'])->name('resume-templates.asset');
    Route::get('/resume-templates', [ResumeTemplateController::class, 'index'])->name('resume-templates.index');
    Route::post('/resume-templates/analyze', [ResumeTemplateController::class, 'analyze'])->middleware('throttle:10,1')->name('resume-templates.analyze');
    Route::delete('/resume-templates/{template}', [ResumeTemplateController::class, 'destroy'])->where('template', '[a-z0-9-]+')->middleware('throttle:20,1')->name('resume-templates.destroy');
    Route::post('/resume-templates', [ResumeTemplateController::class, 'store'])->middleware('throttle:10,1')->name('resume-templates.store');
    Route::get('/staff-access', [StaffAccessController::class, 'index'])->name('staff-access.index');
    Route::get('/master-data/roles', [StaffAccessController::class, 'roles'])->name('staff-access.roles.index');
    Route::post('/master-data/roles', [StaffAccessController::class, 'storeRole'])->middleware('throttle:20,1')->name('staff-access.roles.store');
    Route::patch('/master-data/roles/{role}', [StaffAccessController::class, 'renameRole'])->whereNumber('role')->middleware('throttle:20,1')->name('staff-access.roles.rename');
    Route::delete('/master-data/roles/{role}', [StaffAccessController::class, 'destroyRole'])->whereNumber('role')->middleware('throttle:20,1')->name('staff-access.roles.destroy');
    Route::get('/staff-users', [StaffAccessController::class, 'users'])->name('staff-access.users.index');
    Route::put('/staff-access/roles/{role}', [StaffAccessController::class, 'updateRole'])->whereNumber('role')->middleware('throttle:20,1')->name('staff-access.roles.update');
    Route::post('/staff-users', [StaffAccessController::class, 'storeUser'])->middleware('throttle:10,1')->name('staff-access.users.store');
    Route::put('/staff-users/{staff}', [StaffAccessController::class, 'updateUser'])->whereNumber('staff')->middleware('throttle:20,1')->name('staff-access.users.update');
    Route::get('/coming-soon', [ComingSoonController::class, 'index'])->name('coming-soon.index');
    Route::put('/coming-soon', [ComingSoonController::class, 'update'])->middleware('throttle:10,1')->name('coming-soon.update');
    Route::get('/events', [CommunityEventController::class, 'index'])->middleware(EnforceModuleAccess::class.':event_browse')->name('events.index');
    Route::get('/events/create', [CommunityEventController::class, 'create'])->name('events.create');
    Route::get('/events/settings', [CommunityEventController::class, 'settings'])->name('events.settings');
    Route::put('/events/settings', [CommunityEventController::class, 'saveSettings'])->middleware('throttle:10,1')->name('events.settings.update');
    Route::post('/events', [CommunityEventController::class, 'store'])->middleware('throttle:10,1')->name('events.store');
    Route::get('/events/{event}/edit', [CommunityEventController::class, 'edit'])->whereNumber('event')->name('events.edit');
    Route::post('/events/{event}', [CommunityEventController::class, 'update'])->whereNumber('event')->middleware('throttle:15,1')->name('events.update');
    Route::patch('/events/{event}/status', [CommunityEventController::class, 'status'])->whereNumber('event')->middleware('throttle:20,1')->name('events.status');
    Route::get('/events/{event}/participants', [CommunityEventController::class, 'participants'])->whereNumber('event')->name('events.participants');
    Route::patch('/events/{event}/comments/{comment}', [CommunityEventController::class, 'moderate'])->whereNumber(['event', 'comment'])->middleware('throttle:30,1')->name('events.comments.moderate');
    Route::get('/support-requests', [SupportController::class, 'adminIndex'])->middleware(EnforceModuleAccess::class.':help')->name('support.index');
    Route::get('/support-requests/{ticket}', [SupportController::class, 'adminShow'])->whereNumber('ticket')->middleware(EnforceModuleAccess::class.':help')->name('support.show');
    Route::post('/support-requests/{ticket}', [SupportController::class, 'reply'])->whereNumber('ticket')->middleware('throttle:30,1')->name('support.reply');
    Route::get('/support-requests/guest/{message}/attachment', [SupportController::class, 'guestAttachment'])->whereNumber('message')->middleware(EnforceModuleAccess::class.':help')->name('support.guest-attachment');
    Route::get('/support-requests/{ticket}/screenshot', [SupportController::class, 'screenshot'])->whereNumber('ticket')->middleware(EnforceModuleAccess::class.':help')->name('support.screenshot');

    Route::get('/audit-log', ActivityAuditController::class)->name('audit-log.index');
    Route::get('/post-reports', [PostModerationController::class, 'index'])->name('post-reports.index');
    Route::patch('/member-access/{member}', MemberAccessController::class)->middleware('throttle:30,1')->whereNumber('member')->name('member-access.update');
    Route::get('/reaction-icons', [ReactionIconController::class, 'index'])->name('reaction-icons.index');
    Route::post('/reaction-icons', [ReactionIconController::class, 'create'])->middleware('throttle:10,1')->name('reaction-icons.create');
    Route::patch('/reaction-icons/{type}', [ReactionIconController::class, 'update'])->middleware('throttle:20,1')->name('reaction-icons.update');
    Route::post('/reaction-icons/{type}', [ReactionIconController::class, 'upload'])->middleware('throttle:20,1')->name('reaction-icons.upload');
    Route::delete('/reaction-icons/{type}', [ReactionIconController::class, 'restore'])->middleware('throttle:20,1')->name('reaction-icons.restore');
    Route::post('/post-reviews/{post}', [PostModerationController::class, 'reviewPost'])->middleware('throttle:30,1')->name('post-reviews.update');
    Route::get('/post-reviews/{post}/media', [PostModerationController::class, 'reviewPostMedia'])->middleware('throttle:60,1')->name('post-reviews.media');
    Route::post('/comment-reviews/{comment}', [PostModerationController::class, 'reviewComment'])->middleware('throttle:30,1')->name('comment-reviews.update');
    Route::get('/comment-reviews/{comment}/media', [PostModerationController::class, 'reviewCommentMedia'])->middleware('throttle:60,1')->name('comment-reviews.media');
    Route::get('/post-reports/{report}/media', [PostModerationController::class, 'reportMedia'])->middleware('throttle:60,1')->whereNumber('report')->name('post-reports.media');
    Route::patch('/post-reports/{report}', [PostModerationController::class, 'update'])->middleware('throttle:30,1')->whereNumber('report')->name('post-reports.update');
    Route::get('/achievements', [AchievementBadgeController::class, 'index'])->name('achievements.index');
    Route::post('/achievements/badges/{badge?}', [AchievementBadgeController::class, 'save'])->middleware('throttle:20,1')->name('achievements.save');
    Route::patch('/achievements/badges/{badge}/status', [AchievementBadgeController::class, 'status'])->middleware('throttle:20,1')->name('achievements.status');
    Route::post('/achievements/badges/{badge}/duplicate', [AchievementBadgeController::class, 'duplicate'])->middleware('throttle:20,1')->name('achievements.duplicate');
    Route::delete('/achievements/badges/{badge}', [AchievementBadgeController::class, 'destroy'])->middleware('throttle:20,1')->name('achievements.destroy');
    Route::post('/achievements/work', [AchievementBadgeController::class, 'customWork'])->middleware('throttle:20,1')->name('achievements.work');
    Route::post('/achievements/awards/{award}/revoke', [AchievementBadgeController::class, 'revoke'])->whereNumber('award')->middleware('throttle:20,1')->name('achievements.revoke');
    Route::get('/profile-rewards', [ProfileRewardSettingsController::class, 'edit'])->name('profile-rewards.edit');
    Route::put('/profile-rewards', [ProfileRewardSettingsController::class, 'update'])->middleware('throttle:10,1')->name('profile-rewards.update');
    Route::get('/legal/{document}', [LegalPageController::class, 'edit'])->whereIn('document', ['terms', 'privacy'])->name('legal.edit');
    Route::put('/legal/{document}', [LegalPageController::class, 'update'])->whereIn('document', ['terms', 'privacy'])->middleware('throttle:20,1')->name('legal.update');
    Route::post('/legal/{document}/publish', [LegalPageController::class, 'publish'])->whereIn('document', ['terms', 'privacy'])->middleware('throttle:5,1')->name('legal.publish');
    Route::get('/homepage', [HomepageController::class, 'edit'])->name('homepage.edit');
    Route::get('/public-pages/{page}', [PublicPageController::class, 'edit'])->whereIn('page', PublicPageContent::editorPages())->name('public-pages.edit');
    Route::post('/public-pages/media', [PublicPageController::class, 'uploadMedia'])->middleware('throttle:20,1')->name('public-pages.upload-media');
    Route::put('/public-pages/{page}/{section}', [PublicPageController::class, 'update'])->whereIn('page', PublicPageContent::editorPages())->middleware('throttle:20,1')->name('public-pages.update');
    Route::get('/trend-reports/{path?}', function (Request $request, ?string $path = null) {
        return redirect(ApplicationPath::url('/admin/insight-reports'.($path ? '/'.$path : '')).($request->getQueryString() ? '?'.$request->getQueryString() : ''), 301);
    })->where('path', '[a-zA-Z0-9./-]+')->name('trend-reports.legacy');
    Route::prefix('newsroom')->name('newsletter.')->controller(NewsletterController::class)->group(function (): void {
        Route::get('/', 'setup')->name('setup');
        Route::get('/ai-setup', 'aiSetup')->name('ai-setup');
        Route::post('/ai/test', 'testAi')->middleware('throttle:5,1,newsletter-ai-test')->name('ai.test');
        Route::post('/ai/activate', 'activateAi')->middleware('throttle:10,1,newsletter-ai-activate')->name('ai.activate');
        Route::put('/settings', 'update')->middleware('throttle:60,1,newsletter-settings-update')->name('settings.update');
        Route::post('/image-preview', \App\Http\Controllers\Admin\AI\ImageRulesPreviewController::class)->middleware('throttle:10,1,newsletter-image-preview')->name('image-preview');
        Route::post('/automation', 'automate')->middleware('throttle:10,1,newsletter-automation')->name('automation');
        Route::post('/simulate', 'simulate')->middleware('throttle:20,1,newsletter-simulate')->name('simulate');
        Route::post('/drafts', 'draft')->middleware('throttle:6,1,newsletter-drafts-store')->name('drafts.store');
        Route::get('/runs/{run}', 'run')->whereNumber('run')->middleware('throttle:60,1,newsletter-runs-show')->name('runs.show');
        Route::get('/review', 'review')->name('review');
        Route::put('/issues/{issue}', 'edit')->whereNumber('issue')->middleware('throttle:30,1,newsletter-issues-update')->name('issues.update');
        Route::get('/issues/{issue}', 'show')->whereNumber('issue')->middleware('throttle:60,1,newsletter-issues-show')->name('issues.show');
        Route::post('/render', 'render')->middleware('throttle:60,1,newsletter-render')->name('render');
        Route::post('/issues/{issue}/check', 'check')->whereNumber('issue')->middleware('throttle:20,1,newsletter-issues-check')->name('issues.check');
        Route::post('/issues/{issue}/approve', 'approve')->whereNumber('issue')->middleware('throttle:20,1,newsletter-issues-approve')->name('issues.approve');
        Route::post('/issues/{issue}/reject', 'reject')->whereNumber('issue')->middleware('throttle:20,1,newsletter-issues-reject')->name('issues.reject');
        Route::post('/issues/{issue}/hold', 'hold')->whereNumber('issue')->middleware('throttle:20,1,newsletter-issues-hold')->name('issues.hold');
        Route::post('/issues/{issue}/cover', 'cover')->whereNumber('issue')->middleware('throttle:6,1,newsletter-issues-cover-update')->name('issues.cover.update');
        Route::get('/issues/{issue}/cover', 'coverImage')->whereNumber('issue')->name('issues.cover');
        Route::post('/issues/{issue}/pictures', 'picture')->whereNumber('issue')->middleware('throttle:10,1,newsletter-issues-pictures-store')->name('issues.pictures.store');
        Route::get('/issues/{issue}/pictures/{picture}', 'pictureImage')->whereNumber(['issue', 'picture'])->name('issues.pictures.show');
        Route::get('/preview/{issue?}', 'preview')->whereNumber('issue')->name('preview');
        Route::get('/logs', 'logs')->name('logs');
        Route::patch('/comment-reports/{report}', 'reviewCommentReport')->whereNumber('report')->middleware('throttle:20,1,newsletter-comment-reports')->name('comment-reports.review');
        Route::post('/feeds', 'storeFeed')->middleware('throttle:10,1,newsletter-feeds-store')->name('feeds.store');
        Route::delete('/feeds/{feed}', 'destroyFeed')->whereNumber('feed')->middleware('throttle:20,1,newsletter-feeds-destroy')->name('feeds.destroy');
    });
    Route::get('/insight-reports', [TrendReportController::class, 'index'])->name('trend-reports.index');
    Route::delete('/insight-reports/{report}', [TrendReportController::class, 'destroy'])->whereNumber('report')->middleware('throttle:20,1')->name('trend-reports.destroy');
    Route::get('/insight-reports/subscribers', [TrendReportController::class, 'subscribers'])->name('trend-reports.subscribers');
    Route::get('/insight-reports/comment-reports', [TrendReportController::class, 'commentReports'])->name('trend-reports.comment-reports');
    Route::patch('/insight-reports/comment-reports/{report}', [TrendReportController::class, 'reviewCommentReport'])->whereNumber('report')->middleware('throttle:20,1')->name('trend-reports.comment-reports.review');
    Route::get('/insight-reports/create', [TrendReportController::class, 'edit'])->name('trend-reports.create');
    Route::get('/insight-reports/{report}/edit', [TrendReportController::class, 'edit'])->whereNumber('report')->name('trend-reports.edit');
    Route::post('/insight-reports', [TrendReportController::class, 'save'])->middleware('throttle:20,1')->name('trend-reports.store');
    Route::put('/insight-reports/{report}', [TrendReportController::class, 'save'])->whereNumber('report')->middleware('throttle:20,1')->name('trend-reports.update');

    Route::get('/branding', [SiteBrandingController::class, 'edit'])->name('branding.edit');
    Route::post('/branding', [SiteBrandingController::class, 'update'])->middleware('throttle:10,1')->name('branding.update');
    Route::get('/footer', [SiteFooterController::class, 'edit'])->name('footer.edit');
    Route::put('/footer', [SiteFooterController::class, 'update'])->middleware('throttle:20,1')->name('footer.update');
    Route::get('/interview-preparation', [InterviewCatalogController::class, 'index'])->name('interview-catalog.index');
    Route::get('/interview-preparation/ai', [AiWorkspaceController::class, 'interviewSettings'])->middleware('throttle:60,1')->name('interview-catalog.ai');
    Route::post('/interview-preparation/options', [InterviewCatalogController::class, 'createOption'])->middleware('throttle:20,1')->name('interview-catalog.options.store');
    Route::patch('/interview-preparation/options/{option}', [InterviewCatalogController::class, 'updateOption'])->middleware('throttle:30,1')->whereNumber('option')->name('interview-catalog.options.update');
    Route::post('/interview-preparation/sets', [InterviewCatalogController::class, 'createSet'])->middleware('throttle:20,1')->name('interview-catalog.sets.store');
    Route::patch('/interview-preparation/sets/{set}', [InterviewCatalogController::class, 'updateSet'])->middleware('throttle:30,1')->whereNumber('set')->name('interview-catalog.sets.update');
    Route::post('/interview-preparation/questions', [InterviewCatalogController::class, 'createQuestion'])->middleware('throttle:30,1')->name('interview-catalog.questions.store');
    Route::patch('/interview-preparation/questions/{question}', [InterviewCatalogController::class, 'updateQuestion'])->middleware('throttle:30,1')->whereNumber('question')->name('interview-catalog.questions.update');
    Route::delete('/interview-preparation/options/{option}', [InterviewCatalogController::class, 'deleteOption'])->middleware('throttle:15,1')->whereNumber('option')->name('interview-catalog.options.destroy');
    Route::delete('/interview-preparation/sets/{set}', [InterviewCatalogController::class, 'deleteSet'])->middleware('throttle:15,1')->whereNumber('set')->name('interview-catalog.sets.destroy');
    Route::delete('/interview-preparation/questions/{question}', [InterviewCatalogController::class, 'deleteQuestion'])->middleware('throttle:15,1')->whereNumber('question')->name('interview-catalog.questions.destroy');
    Route::post('/interview-preparation/questions/bulk-delete', [InterviewCatalogController::class, 'bulkDeleteQuestions'])->middleware('throttle:15,1')->name('interview-catalog.questions.bulk-destroy');
    Route::post('/interview-preparation/questions/bulk-move', [InterviewCatalogController::class, 'bulkMoveQuestions'])->middleware('throttle:15,1')->name('interview-catalog.questions.bulk-move');
    Route::post('/interview-preparation/questions/import', [InterviewCatalogController::class, 'import'])->middleware('throttle:5,1')->name('interview-catalog.questions.import');
    Route::get('/interview-preparation/questions/template', [InterviewCatalogController::class, 'template'])->name('interview-catalog.questions.template');
    Route::put('/interview-preparation/settings', [InterviewCatalogController::class, 'updateSettings'])->middleware('throttle:20,1')->name('interview-catalog.settings.update');
    // Admin AI course authoring. Static paths are declared before /{draft}.
    Route::prefix('/learning/ai-courses')->name('ai-courses.')->group(function (): void {
        // Laravel's unprefixed numeric throttles share the actor key across unrelated routes.
        // Preserve both ceilings, but editing a brief must not consume a generation attempt.
        $courseEdit = 'throttle:20,1,course-authoring-edit:';
        $courseGenerate = 'throttle:10,1,course-authoring-generate:';
        $pages = AiCoursePagesController::class;
        $drafts = AiCourseDraftController::class;
        $lessons = AiCourseLessonController::class;
        $generation = AiCourseGenerationController::class;
        Route::get('/', [$pages, 'overview'])->name('overview');
        Route::get('/all', [$pages, 'index'])->name('index');
        Route::get('/create', [$pages, 'create'])->name('create');
        Route::post('/', [$drafts, 'store'])->middleware($courseEdit)->name('store');
        Route::get('/review', [$pages, 'review'])->name('review');
        Route::get('/releases', [$pages, 'releases'])->name('releases');
        Route::post('/releases/{release}/archive', [AiCourseReleaseController::class, 'archive'])->whereNumber('release')->middleware($courseEdit)->name('releases.archive');
        Route::get('/analytics', [$pages, 'analytics'])->name('analytics');
        Route::get('/guide', [$pages, 'guide'])->name('guide');
        Route::put('/settings', [$drafts, 'settings'])->middleware($courseEdit)->name('settings.update');
        Route::get('/{draft}/{step?}', [$pages, 'workspace'])->whereNumber(['draft', 'step'])->name('workspace');
        Route::put('/{draft}/brief', [$drafts, 'updateBrief'])->whereNumber('draft')->middleware($courseEdit)->name('brief.update');
        Route::post('/{draft}/cover', [AiCourseCoverController::class, 'generate'])->whereNumber('draft')->middleware($courseGenerate)->name('cover.generate');
        Route::delete('/{draft}/cover', [AiCourseCoverController::class, 'remove'])->whereNumber('draft')->middleware($courseEdit)->name('cover.remove');
        Route::post('/{draft}/cover/decision', [AiCourseCoverController::class, 'decide'])->whereNumber('draft')->middleware($courseEdit)->name('cover.decide');
        Route::get('/{draft}/cover/{attempt}', [AiCourseCoverController::class, 'version'])->whereNumber('draft')->whereUuid('attempt')->name('cover.version');
        Route::put('/{draft}/details', [$drafts, 'updateDetails'])->whereNumber('draft')->middleware($courseEdit)->name('details.update');
        Route::post('/{draft}/details', [$generation, 'details'])->whereNumber('draft')->middleware($courseGenerate)->name('details.generate');
        Route::get('/{draft}/cover', [AiCourseCoverController::class, 'preview'])->whereNumber('draft')->name('cover.preview');
        Route::post('/{draft}/media', [AiCourseMediaController::class, 'upload'])->whereNumber('draft')->middleware($courseEdit)->name('media.upload');
        Route::get('/{draft}/media/{filename}', [AiCourseMediaController::class, 'show'])->whereNumber('draft')->where('filename', '[A-Za-z0-9]{40}\\.(?:jpg|jpeg|png|webp)')->name('media.show');
        Route::post('/{draft}/lessons/{lesson}/picture', [AiCourseMediaController::class, 'generate'])->whereNumber(['draft', 'lesson'])->scopeBindings()->middleware($courseGenerate)->name('lessons.picture');
        Route::post('/{draft}/lessons/{lesson}/picture/version', [AiCourseMediaController::class, 'restore'])->whereNumber(['draft', 'lesson'])->scopeBindings()->middleware($courseEdit)->name('lessons.picture.restore');
        Route::post('/{draft}/pictures', [AiCourseMediaController::class, 'generateAll'])->whereNumber('draft')->middleware($courseGenerate)->name('pictures.generate');
        Route::post('/{draft}/outline', [$generation, 'outline'])->whereNumber('draft')->middleware($courseGenerate)->name('outline.generate');
        Route::post('/{draft}/lessons', [$lessons, 'store'])->whereNumber('draft')->middleware($courseEdit)->name('lessons.store');
        Route::put('/{draft}/lessons/{lesson}', [$lessons, 'update'])->whereNumber(['draft', 'lesson'])->scopeBindings()->middleware($courseEdit)->name('lessons.update');
        Route::post('/{draft}/lessons/{lesson}/move', [$lessons, 'move'])->whereNumber(['draft', 'lesson'])->scopeBindings()->middleware($courseEdit)->name('lessons.move');
        Route::delete('/{draft}/lessons/{lesson}', [$lessons, 'destroy'])->whereNumber(['draft', 'lesson'])->scopeBindings()->middleware($courseEdit)->name('lessons.destroy');
        Route::post('/{draft}/drafts', [$generation, 'drafts'])->whereNumber('draft')->middleware($courseGenerate)->name('drafts.generate');
        Route::put('/{draft}/lessons/{lesson}/content', [$lessons, 'content'])->whereNumber(['draft', 'lesson'])->scopeBindings()->middleware($courseEdit)->name('lessons.content');
        Route::post('/{draft}/lessons/{lesson}/ai-edit', [AiCourseEditController::class, 'lesson'])->whereNumber(['draft', 'lesson'])->scopeBindings()->middleware('throttle:60,1,course-authoring-ai-edit:')->name('lessons.ai-edit');
        Route::post('/{draft}/lessons/{lesson}/review', [$lessons, 'review'])->whereNumber(['draft', 'lesson'])->scopeBindings()->middleware($courseEdit)->name('lessons.review');
        Route::post('/{draft}/lessons/{lesson}/visuals', [$lessons, 'visuals'])->whereNumber(['draft', 'lesson'])->scopeBindings()->middleware('throttle:60,1,course-authoring-visuals:')->name('lessons.visuals');
        Route::post('/{draft}/checks', [$drafts, 'checks'])->whereNumber('draft')->middleware($courseEdit)->name('checks.run');
        Route::post('/{draft}/submit', [$drafts, 'submit'])->whereNumber('draft')->middleware($courseEdit)->name('submit');
        Route::post('/{draft}/approve', [$drafts, 'approve'])->whereNumber('draft')->middleware($courseEdit)->name('approve');
        Route::post('/{draft}/publish', [$drafts, 'publish'])->whereNumber('draft')->middleware($courseEdit)->name('publish');
        Route::post('/{draft}/changes/discard', [$drafts, 'discardChanges'])->whereNumber('draft')->middleware($courseEdit)->name('changes.discard');
        Route::post('/{draft}/new-course', [$drafts, 'saveAsNew'])->whereNumber('draft')->middleware($courseEdit)->name('save-as-new');
        Route::post('/{draft}/reopen', [$drafts, 'reopen'])->whereNumber('draft')->middleware($courseEdit)->name('reopen');
        Route::delete('/{draft}', [$drafts, 'destroy'])->whereNumber('draft')->middleware($courseEdit)->name('destroy');
    });
    Route::get('/learning/courses', [LearningCourseController::class, 'index'])->name('learning-courses.index');
    Route::get('/learning/courses/import', [LearningCourseImportController::class, 'create'])->name('learning-courses.import');
    Route::post('/learning/courses/import', [LearningCourseImportController::class, 'store'])->middleware('throttle:5,1')->name('learning-courses.import.store');
    Route::post('/learning/courses/import/validate', [LearningCourseImportController::class, 'validateWorkbook'])->middleware('throttle:10,1')->block(60, 10)->name('learning-courses.import.validate');
    Route::post('/learning/courses/import/drafts', [LearningCourseImportController::class, 'createDrafts'])->middleware('throttle:10,1')->block(60, 10)->name('learning-courses.import.drafts');
    Route::get('/learning/courses/import/sample', [LearningCourseImportController::class, 'sample'])->name('learning-courses.import.sample');
    Route::get('/learning/courses/import/{course}/review', [LearningCourseImportController::class, 'review'])->whereNumber('course')->name('learning-courses.import.review');
    Route::post('/learning/courses/import/{course}/review', [LearningCourseImportController::class, 'saveReview'])->whereNumber('course')->middleware('throttle:10,1')->block(60, 10)->name('learning-courses.import.save-review');
    Route::get('/learning/courses/import/{course}/finalize', [LearningCourseImportController::class, 'finalize'])->whereNumber('course')->name('learning-courses.import.finalize');
    Route::post('/learning/courses/import/{course}/finalize', [LearningCourseImportController::class, 'publish'])->whereNumber('course')->middleware('throttle:10,1')->block(60, 10)->name('learning-courses.import.finalize.publish');
    Route::get('/learning/courses/import/template', [LearningCourseImportController::class, 'template'])->name('learning-courses.import.template');
    Route::post('/learning/courses/ai-edit', [AiCourseEditController::class, 'library'])->middleware('throttle:60,1,course-authoring-ai-edit:')->name('learning-courses.ai-edit');
    Route::get('/learning/courses/create', [LearningCourseController::class, 'create'])->name('learning-courses.create');
    Route::post('/learning/editor-media/draft', [CourseEditorMediaController::class, 'uploadDraft'])->middleware('throttle:20,1')->name('learning-courses.editor-media.draft.upload');
    Route::get('/learning/editor-media/draft/{scope}/{filename}', [CourseEditorMediaController::class, 'showDraft'])->whereIn('scope', ['public', 'lesson'])->where('filename', '[A-Za-z0-9]{40}\\.(?:jpg|jpeg|png|webp)')->name('learning-courses.editor-media.draft.show');
    Route::post('/learning/courses/{course}/editor-media', [CourseEditorMediaController::class, 'upload'])->whereNumber('course')->middleware('throttle:20,1')->name('learning-courses.editor-media.upload');
    Route::post('/learning/courses', [LearningCourseController::class, 'store'])->middleware('throttle:15,1')->name('learning-courses.store');
    Route::get('/learning/courses/{course}/edit', [LearningCourseController::class, 'edit'])->whereNumber('course')->name('learning-courses.edit');
    Route::put('/learning/courses/{course}', [LearningCourseController::class, 'update'])->middleware('throttle:20,1')->whereNumber('course')->name('learning-courses.update');
    Route::get('/learning/courses/{course}/update', [LearningCourseUpdateController::class, 'review'])->whereNumber('course')->name('learning-courses.update-review');
    Route::post('/learning/courses/{course}/update', [LearningCourseUpdateController::class, 'publish'])->middleware('throttle:20,1')->whereNumber('course')->name('learning-courses.update-publish');
    Route::delete('/learning/courses/{course}/update', [LearningCourseUpdateController::class, 'discard'])->middleware('throttle:20,1')->whereNumber('course')->name('learning-courses.update-discard');
    Route::post('/learning/courses/{course}/update/new-course', [LearningCourseUpdateController::class, 'copy'])->middleware('throttle:10,1')->whereNumber('course')->name('learning-courses.update-copy');
    Route::get('/learning/courses/{course}/history', [LearningCourseUpdateController::class, 'history'])->whereNumber('course')->name('learning-courses.history');
    Route::post('/learning/courses/{course}/history/{version}/restore', [LearningCourseUpdateController::class, 'restore'])->middleware('throttle:10,1')->whereNumber(['course', 'version'])->name('learning-courses.history.restore');
    Route::delete('/learning/courses/{course}', [LearningCourseController::class, 'destroy'])->middleware('throttle:15,1')->whereNumber('course')->name('learning-courses.destroy');
    Route::patch('/learning/courses/{course}/publish', [LearningCourseController::class, 'toggle'])->middleware('throttle:20,1')->whereNumber('course')->name('learning-courses.publish');
    Route::patch('/learning/courses/{course}/archive', [LearningCourseController::class, 'archive'])->middleware('throttle:20,1')->whereNumber('course')->name('learning-courses.archive');
    Route::get('/learning/courses/questions/lesson-template', [LearningCourseContentController::class, 'lessonQuestionTemplate'])->name('learning-courses.questions.lesson-template');
    Route::get('/learning/courses/catalog-settings', [LearningCatalogSettingsController::class, 'edit'])->name('learning-courses.catalog-settings');
    Route::put('/learning/courses/catalog-settings', [LearningCatalogSettingsController::class, 'update'])->middleware('throttle:20,1')->name('learning-courses.catalog-settings.update');
    Route::get('/learning/courses/questions/template', [LearningCourseContentController::class, 'template'])->name('learning-courses.questions.template');
    Route::get('/learning/courses/{course}/reviews', [LearningCourseReviewController::class, 'index'])->whereNumber('course')->name('learning-courses.reviews');
    Route::patch('/learning/courses/{course}/reviews/{review}', [LearningCourseReviewController::class, 'update'])->middleware('throttle:30,1')->whereNumber(['course', 'review'])->name('learning-courses.reviews.update');
    Route::get('/learning/courses/{course}/content', [LearningCourseContentController::class, 'index'])->whereNumber('course')->name('learning-courses.content');
    Route::put('/learning/courses/{course}/practice-settings', [LearningCourseContentController::class, 'settings'])->middleware('throttle:20,1')->whereNumber('course')->name('learning-courses.practice-settings');
    Route::post('/learning/courses/{course}/questions', [LearningCourseContentController::class, 'question'])->middleware('throttle:30,1')->whereNumber('course')->name('learning-courses.questions.store');
    Route::put('/learning/courses/{course}/questions/{question}', [LearningCourseContentController::class, 'updateQuestion'])->middleware('throttle:30,1')->whereNumber(['course', 'question'])->name('learning-courses.questions.update');
    Route::patch('/learning/courses/{course}/questions/{question}/status', [LearningCourseContentController::class, 'questionStatus'])->middleware('throttle:30,1')->whereNumber(['course', 'question'])->name('learning-courses.questions.status');
    Route::post('/learning/courses/{course}/questions/import', [LearningCourseContentController::class, 'import'])->middleware('throttle:5,1')->whereNumber('course')->name('learning-courses.questions.import');
    Route::post('/learning/courses/{course}/resources', [LearningCourseContentController::class, 'resource'])->middleware('throttle:15,1')->whereNumber('course')->name('learning-courses.resources.store');
    Route::put('/learning/courses/{course}/resources/{resource}', [LearningCourseContentController::class, 'updateResource'])->middleware('throttle:20,1')->whereNumber(['course', 'resource'])->name('learning-courses.resources.update');
    Route::patch('/learning/courses/{course}/resources/{resource}/status', [LearningCourseContentController::class, 'resourceStatus'])->middleware('throttle:20,1')->whereNumber(['course', 'resource'])->name('learning-courses.resources.status');
    Route::get('/exam-simulator/pmp/questions', [PmpExamBankController::class, 'index'])->name('pmp-questions.index');
    Route::get('/exam-simulator/pmp/questions/create', [PmpExamBankController::class, 'create'])->name('pmp-questions.create');
    Route::get('/exam-simulator/pmp/questions/{question}/edit', [PmpExamBankController::class, 'edit'])->whereNumber('question')->name('pmp-questions.edit');
    Route::get('/exam-simulator/pmp/questions/sample-options', [PmpExamBankController::class, 'sampleOptions'])->middleware('throttle:60,1')->name('pmp-questions.sample-options');
    Route::put('/exam-simulator/pmp/settings', [PmpExamBankController::class, 'updateSettings'])->middleware('throttle:20,1')->name('pmp-questions.settings');
    Route::post('/exam-simulator/pmp/questions', [PmpExamBankController::class, 'store'])->middleware('throttle:30,1')->name('pmp-questions.store');
    Route::put('/exam-simulator/pmp/questions/{question}', [PmpExamBankController::class, 'update'])->middleware('throttle:30,1')->whereNumber('question')->name('pmp-questions.update');
    Route::patch('/exam-simulator/pmp/questions/{question}/status', [PmpExamBankController::class, 'toggle'])->middleware('throttle:30,1')->whereNumber('question')->name('pmp-questions.status');
    Route::post('/exam-simulator/pmp/questions/activate-approved', [PmpExamBankController::class, 'activateApproved'])->middleware('throttle:5,1')->name('pmp-questions.activate-approved');
    Route::post('/exam-simulator/pmp/questions/bulk-delete', [PmpExamBankController::class, 'bulkDestroy'])->middleware('throttle:15,1')->name('pmp-questions.bulk-destroy');
    Route::post('/exam-simulator/pmp/questions/import', [PmpExamBankController::class, 'import'])->middleware('throttle:5,1')->name('pmp-questions.import');
    Route::get('/exam-simulator/pmp/questions/template', [PmpExamBankController::class, 'template'])->name('pmp-questions.template');
    Route::get('/exam-simulator/pmp', [AdminPmpPublicPageController::class, 'edit'])->name('pmp-public.edit');
    Route::put('/exam-simulator/pmp', [AdminPmpPublicPageController::class, 'update'])->middleware('throttle:20,1')->name('pmp-public.update');
    Route::put('/homepage', [HomepageController::class, 'update'])->middleware('throttle:20,1')->name('homepage.update');
    Route::post('/homepage/images', [HomepageController::class, 'upload'])->middleware('throttle:20,1')->name('homepage.upload');
    Route::get('/page-visibility', [PageVisibilityController::class, 'edit'])->name('page-visibility.edit');
    Route::put('/page-visibility', [PageVisibilityController::class, 'update'])->middleware('throttle:20,1')->name('page-visibility.update');
    Route::get('/module-control', [ModuleControlController::class, 'edit'])->name('module-control.edit');
    Route::put('/module-control', [ModuleControlController::class, 'update'])->middleware('throttle:20,1')->name('module-control.update');
    Route::get('/navigation', [MasterDataController::class, 'navigationIndex'])->name('navigation.index');
    Route::post('/navigation', [MasterDataController::class, 'store'])->middleware('throttle:20,1')->name('navigation.store');
    Route::patch('/navigation/{masterDataOption}', [MasterDataController::class, 'update'])->middleware('throttle:30,1')->name('navigation.update');
    Route::get('/membership-overview', [MembershipAdministrationController::class, 'overview'])->middleware('throttle:60,1')->name('membership-overview.index');
    Route::get('/membership-payments', [MembershipAdministrationController::class, 'payments'])->middleware('throttle:60,1')->name('membership-payments.index');
    Route::get('/membership-settings', [MembershipAdministrationController::class, 'settings'])->name('membership-settings.index');
    Route::put('/membership-settings', [MembershipAdministrationController::class, 'updateSettings'])->middleware('throttle:20,1')->name('membership-settings.update');
    Route::get('/module-access', [ModuleAccessController::class, 'index'])->name('module-access.index');
    Route::put('/module-access', [ModuleAccessController::class, 'update'])->middleware('throttle:20,1')->name('module-access.update');
    Route::get('/membership-validity', [MembershipValidityController::class, 'index'])->middleware('throttle:60,1')->name('membership-validity.index');
    Route::post('/membership-validity/plans', [PlanCatalogController::class,'create'])->middleware('throttle:20,1')->name('membership-validity.plans.create');
    Route::post('/membership-validity/plans/{plan}/state', [PlanCatalogController::class,'state'])->middleware('throttle:20,1')->name('membership-validity.plans.state');
    Route::get('/membership-validity/plans/{plan}/history', [PlanCatalogController::class,'history'])->middleware('throttle:60,1')->name('membership-validity.plans.history');
    Route::put('/membership-validity/signup-plans/{plan}', [MembershipValidityController::class, 'saveSignupPlan'])->where('plan', '[a-z][a-z0-9_]{1,15}')->middleware('throttle:20,1')->name('membership-validity.signup-plans');
    Route::put('/membership-validity/durations', [MembershipValidityController::class, 'saveDuration'])->middleware('throttle:20,1')->name('membership-validity.durations');
    Route::put('/membership-validity/members/{member}', [MembershipValidityController::class, 'updateGrant'])->whereNumber('member')->middleware('throttle:20,1')->name('membership-validity.members');
    Route::get('/master-data', [MasterDataController::class, 'index'])->name('master-data.index');
    Route::post('/master-data', [MasterDataController::class, 'store'])->middleware('throttle:20,1')->name('master-data.store');
    Route::patch('/master-data/{masterDataOption}', [MasterDataController::class, 'update'])->middleware('throttle:30,1')->name('master-data.update');
    Route::delete('/master-data/{masterDataOption}', [MasterDataController::class, 'destroy'])->middleware('throttle:20,1')->name('master-data.destroy');
});

Route::get('/', [HomeController::class, 'index'])->name('home');
Route::post('/language', \App\Http\Controllers\PublicSite\LanguageController::class)->middleware('throttle:20,1')->name('language.update');
// Public, browser-only career exploration; requires no account, API or database records.
Route::get('/discover-pm', DiscoverPmController::class)->name('discover-pm.index');
// Published newsletter issues. Independent of the Insights article store, but under the same `trends` plan entitlement.
Route::get('/search', GrowthSearchController::class)->middleware('throttle:60,1,growth-search')->name('growth.search');
Route::get('/newsroom', [App\Http\Controllers\PublicSite\NewsletterController::class, 'index'])->middleware(EnforceModuleAccess::class.':trends')->name('newsroom.index');
Route::get('/newsroom/{slug}', [App\Http\Controllers\PublicSite\NewsletterController::class, 'show'])->where('slug', '[a-z0-9-]+')->middleware(EnforceModuleAccess::class.':trends')->name('newsroom.show');
Route::get('/newsroom/{slug}/cover', [App\Http\Controllers\PublicSite\NewsletterController::class, 'cover'])->where('slug', '[a-z0-9-]+')->name('newsroom.cover');
Route::get('/newsroom/{slug}/pictures/{picture}', [App\Http\Controllers\PublicSite\NewsletterController::class, 'picture'])->where('slug', '[a-z0-9-]+')->whereNumber('picture')->name('newsroom.picture');
Route::get('/newsroom/{slug}/comments', [NewsroomInteractionController::class, 'comments'])->where('slug', '[a-z0-9-]+')->middleware([EnforceModuleAccess::class.':trends', 'throttle:60,1,newsroom-comments'])->name('newsroom.comments');
Route::middleware(['auth', 'pm.member', 'verified', 'pm.onboarded', EnforceModuleAccess::class.':trends', 'throttle:40,1,newsroom-engagement'])->prefix('newsroom/{slug}')->where(['slug' => '[a-z0-9-]+'])->name('newsroom.')
    ->controller(NewsroomInteractionController::class)->group(function (): void {
        Route::match(['POST', 'DELETE'], '/reaction', 'reaction')->name('reaction');
        Route::match(['POST', 'DELETE'], '/bookmark', 'bookmark')->name('bookmark');
        Route::post('/comments', 'comment')->name('comments.store');
        Route::match(['PATCH', 'DELETE'], '/comments/{comment}', 'manageComment')->whereNumber('comment')->name('comments.manage');
        Route::match(['POST', 'DELETE'], '/comments/{comment}/{action}', 'commentAction')->whereNumber('comment')->whereIn('action', ['like', 'reactions', 'report'])->name('comments.action');
    });
Route::get('/newsletter/{slug}', [App\Http\Controllers\PublicSite\NewsletterController::class, 'show'])->where('slug', '[a-z0-9-]+')->middleware(EnforceModuleAccess::class.':trends')->name('newsletter.show');
Route::get('/newsletter/{slug}/cover', [App\Http\Controllers\PublicSite\NewsletterController::class, 'cover'])->where('slug', '[a-z0-9-]+')->name('newsletter.cover');
// Insights (formerly Trends). Retired in favour of Newsroom by EnsureInsightsEnabled unless INSIGHTS_ENABLED is on.
Route::get('/insights', [ContentPagesController::class, 'trends'])->middleware(EnforceModuleAccess::class.':trends')->name('pm-trends.index');
Route::get('/insights/{slug}/cover/{filename}', [ContentPagesController::class, 'trendCover'])
    ->where('slug', '[a-z0-9-]+')->where('filename', '[a-fA-F0-9-]{36}\.webp')->name('pm-trends.cover');
Route::get('/insights/{slug}', [ContentPagesController::class, 'show'])
    ->where('slug', '[a-z0-9-]+')->middleware(EnforceModuleAccess::class.':trends')->name('pm-trends.show');
// Old published links remain resolvable, including cover images and query strings.
Route::get('/pm-trends/{path?}', function (Request $request, ?string $path = null) {
    return redirect(ApplicationPath::url('/insights'.($path ? '/'.$path : '')).($request->getQueryString() ? '?'.$request->getQueryString() : ''), 301);
})->where('path', '[a-zA-Z0-9./-]+');
Route::get('/insights/{slug}/comments', [InsightInteractionController::class, 'comments'])->middleware([EnforceModuleAccess::class.':trends', 'throttle:60,1']);
Route::middleware(['auth', 'pm.member', 'verified', 'pm.onboarded', EnforceModuleAccess::class.':trends', 'throttle:40,1'])->group(function (): void {
    $controller = InsightInteractionController::class;
    Route::post('/insights/subscription', [$controller, 'subscription']);
    Route::match(['POST', 'DELETE'], '/insights/{slug}/reaction', [$controller, 'reaction']);
    Route::match(['POST', 'DELETE'], '/insights/{slug}/bookmark', [$controller, 'bookmark']);
    Route::post('/insights/{slug}/comments', [$controller, 'comment']);
    Route::match(['POST', 'DELETE'], '/insights/{slug}/comments/{comment}/{action}', [$controller, 'commentAction'])->whereNumber('comment')->whereIn('action', ['like', 'reactions', 'report']);
});
Route::delete('/insights/subscription', [InsightInteractionController::class, 'subscription'])->middleware(['auth', 'verified', 'throttle:40,1']);
Route::get('/pricing', [TemporaryMembershipController::class, 'publicPricing'])->name('pricing');
Route::get('/explore-ai', [ContentPagesController::class, 'exploreAi'])->name('explore-ai');
Route::get('/how-to-purchase', PurchaseGuideController::class)->name('how-to-purchase');
Route::get('/community', [PostController::class, 'index'])->middleware(EnforceModuleAccess::class.':community')->name('community.index');
// Numeric throttles use explicit prefixes so background reads do not consume write quotas.
Route::get('/community/feed-page', [PostController::class, 'feedPage'])->middleware(['throttle:90,1,community-feed-read:', FeedPerformanceTiming::class])->middleware(EnforceModuleAccess::class.':community')->name('community.feed-page');
Route::get('/learning', [LearningController::class, 'index'])->middleware(EnforceModuleAccess::class.':learning_catalog')->name('learning.index');
Route::get('/learning/editor-media/{course}/{scope}/{filename}', [CourseEditorMediaController::class, 'show'])->whereNumber('course')->whereIn('scope', ['public', 'lesson'])->where('filename', '[A-Za-z0-9]{40}\\.(?:jpg|jpeg|png|webp)')->name('learning.editor-media.show');
Route::get('/learning/courses/{course}', [DemoCourseController::class, 'show'])->middleware(EnforceModuleAccess::class.':course_browse')->name('learning.courses.show');
Route::get('/learning/my-learning', [CourseLearningController::class, 'index'])->middleware(EnforceModuleAccess::class.':learning_progress')->name('learning.my-learning');
Route::get('/learning/certificates', [CourseLearningController::class, 'certificates'])->middleware(EnforceModuleAccess::class.':certificate')->name('learning.certificates');
Route::get('/learning/courses/{course}/lessons/{lesson}', [CourseLearningController::class, 'show'])->whereNumber('lesson')->name('learning.courses.lesson');
Route::get('/profile-media/{kind}/{filename}', [SettingsProfileController::class, 'showProfileImage'])
    ->where(['kind' => 'avatar|cover', 'filename' => '[a-zA-Z0-9._-]+'])->name('profile-media.show');
Route::get('/post-media/{filename}', [PostController::class, 'media'])->where('filename', '[a-zA-Z0-9._-]+')->middleware(EnforceModuleAccess::class.':community')->name('posts.media');
Route::get('/posts/{post}/check-media/{filename}', [PostController::class, 'checkMedia'])->middleware(['auth', 'pm.member'])->where('filename', '[a-zA-Z0-9._-]+')->name('posts.check-media');
Route::get('/posts/{post}/media/{filename}', [PostController::class, 'privateMedia'])->where('filename', '[a-zA-Z0-9._-]+')->middleware(EnforceModuleAccess::class.':community')->name('posts.private-media');
// Exact private review endpoint must precede the public /posts/{post} binding.
Route::get('/posts/check-feed', [PostManagementController::class, 'checkFeed'])
    ->middleware(['auth', 'pm.member', 'verified', 'pm.onboarded', 'throttle:30,1,community-post-check-read:'])->middleware(EnforceModuleAccess::class.':community')->name('posts.check-feed');
Route::get('/posts/{post}', [PostController::class, 'show'])->middleware(EnforceModuleAccess::class.':community')->name('posts.show');
Route::get('/posts/{post}/reactions/users', [PostInteractionController::class, 'reactionUsers'])->middleware('throttle:60,1,community-reaction-roster:')->middleware(EnforceModuleAccess::class.':community')->name('posts.reactions.users');
Route::get('/posts/{post}/comments/preview', [PostInteractionController::class, 'previewComments'])->middleware('throttle:60,1,community-comment-read:')->middleware(EnforceModuleAccess::class.':community')->name('posts.comments.preview');
Route::get('/posts/{post}/comments/{comment}/check-status', [PostInteractionController::class, 'commentCheckStatus'])->middleware(['auth', 'pm.member', 'throttle:60,1,community-comment-check-read:'])->name('posts.comments.check-status');
Route::get('/posts/{post}/comments/{comment}/replies', [PostInteractionController::class, 'replies'])->middleware('throttle:60,1,community-comment-read:')->withTrashed()->middleware(EnforceModuleAccess::class.':community')->name('posts.comments.replies');
Route::get('/posts/{post}/comments/{comment}/media/{filename}', [PostInteractionController::class, 'commentMedia'])
    ->where('filename', '[a-zA-Z0-9._-]+')->middleware('throttle:120,1,community-comment-media:')->middleware(EnforceModuleAccess::class.':community')->name('posts.comments.media');
Route::get('/daily-challenge', [ScenarioController::class, 'index'])->middleware(EnforceModuleAccess::class.':daily')->name('scenarios.index');
Route::get('/scenarios/{scenario:slug}', [ScenarioController::class, 'show'])->middleware(EnforceModuleAccess::class.':daily')->name('scenarios.show');
Route::get('/scenarios/{scenario}/cover/{filename}', [ScenarioController::class, 'cover'])
    ->whereNumber('scenario')->where('filename', '[0-9a-fA-F]{8}(?:-[0-9a-fA-F]{4}){3}-[0-9a-fA-F]{12}\\.webp')->name('scenarios.cover');
Route::get('/comment-images/{name}', [\App\Http\Controllers\Community\CommentImageController::class, 'show'])
    ->where('name', '[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}\.(?:webp|gif)')->middleware('throttle:300,1,comment-image-read:')->name('comment-images.show');
// Member email login is independent of the administrator Fortify endpoint.
Route::middleware(['guest', 'throttle:20,1'])->group(function () {
    Route::post('/api/auth/login-code', [MemberLoginCodeController::class, 'start'])->block(15, 15);
    Route::post('/api/auth/login-code/resend', [MemberLoginCodeController::class, 'resend'])->block(15, 15);
    Route::post('/login/verify-code', [MemberLoginCodeController::class, 'verify'])->block(15, 15);
    Route::post('/api/auth/login-code/cancel', [MemberLoginCodeController::class, 'cancel'])->block(15, 15);
});
// Google is a separate member-only OAuth flow; the callback also handles a
// pre-confirmed signed-in member linking their own existing account.
Route::get('/auth/google', [GoogleMemberAuthController::class, 'start'])
    ->middleware(['guest', 'throttle:10,1'])->block(30, 30)->name('google.start');
Route::get('/auth/google/callback', [GoogleMemberAuthController::class, 'callback'])
    ->middleware('throttle:10,1')->block(30, 30)->name('google.callback');
Route::post('/auth/google/link', [GoogleMemberAuthController::class, 'link'])
    ->middleware(['auth', 'pm.member', 'verified', 'pm.onboarded', 'throttle:5,1'])->block(30, 30)->name('google.link');
Route::redirect('/join/step/1', ApplicationPath::url('/register'))->name('join.account');
Route::middleware(['guest', 'throttle:15,1'])->group(function () {
    Route::get('/join/mobile', [OnboardingController::class, 'mobile'])->name('join.mobile');
    Route::post('/api/auth/mobile-code', [MobileVerificationController::class, 'send'])->block(15, 15);
    Route::post('/api/auth/mobile-code/verify', [MobileVerificationController::class, 'verify'])->block(15, 15);
});
Route::post('/join/email', [OnboardingController::class, 'beginRegistration'])->middleware('throttle:15,1')->name('join.email');
Route::get('/join/step/2', [OnboardingController::class, 'profile'])->middleware('pm.member:true')->name('join.profile');
Route::post('/join/step/2', [OnboardingController::class, 'saveProfile'])->middleware(['pm.member:true', 'throttle:10,1'])->name('join.profile.save');
Route::post('/api/auth/send-verification-code', [EmailVerificationCodeController::class, 'sendCode'])->middleware(['pm.member:true', 'throttle:15,1']);
Route::post('/api/auth/verify-code', [EmailVerificationCodeController::class, 'verifyCode'])->middleware(['pm.member:true', 'throttle:30,1']);
Route::get('/about', [ContentPagesController::class, 'about'])->name('about');
Route::get('/terms', [App\Http\Controllers\PublicSite\LegalPageController::class, 'terms'])->name('terms');
Route::get('/privacy', [App\Http\Controllers\PublicSite\LegalPageController::class, 'privacy'])->name('privacy');
// Static public support destinations for the PMP footer; no APIs or database queries.
Route::get('/help-center', [SupportController::class, 'entry'])->middleware(EnforceModuleAccess::class.':help')->name('help-center');
Route::get('/contact', [ContactController::class, 'legacy'])->name('contact');
Route::post('/contact', [ContactController::class, 'submit'])->middleware('throttle:5,10')->name('contact.submit');
Route::get('/contact/confirm/{token}', [ContactController::class, 'confirm'])
    ->middleware(['signed', 'throttle:10,1'])->where('token', '[A-Za-z0-9]{64}')->name('contact.confirm');
Route::get('/refund-policy', [ContentPagesController::class, 'refundPolicy'])->name('refund-policy');
// Public resume content; no AI request or resume data access.
Route::get('/ai-resume-assistant', [ContentPagesController::class, 'resumeAssistant'])->name('ai-resume-assistant');

// Published event catalog and server-side registration/discussion.
Route::get('/events', [EventPreviewController::class, 'index'])->middleware(EnforceModuleAccess::class.':event_browse')->name('events.index');
Route::middleware(['auth', 'pm.member', 'verified', 'pm.onboarded'])->group(function (): void {
    Route::get('/events/create', [EventPreviewController::class, 'create'])->name('events.create');
    Route::post('/events', [EventPreviewController::class, 'store'])->middleware('throttle:5,1')->name('events.store');
    Route::get('/events/host/{event}/registrants', [EventPreviewController::class, 'registrants'])->whereNumber('event')->name('events.registrants');
    Route::get('/events/host/{event}/registrants/download', [EventPreviewController::class, 'downloadRegistrants'])->whereNumber('event')->middleware('throttle:10,1')->name('events.registrants.download');
});
Route::get('/events/{slug}', [EventPreviewController::class, 'show'])->where('slug', '[a-z0-9-]+')->middleware(EnforceModuleAccess::class.':event_browse')->name('events.show');
Route::post('/events/{slug}/register', [EventPreviewController::class, 'register'])->where('slug', '[a-z0-9-]+')->middleware('throttle:5,1')->middleware(EnforceModuleAccess::class.':event_browse')->name('events.register');
Route::post('/events/{slug}/comments', [EventPreviewController::class, 'comment'])->where('slug', '[a-z0-9-]+')->middleware('throttle:5,1')->middleware(EnforceModuleAccess::class.':event_browse')->name('events.comments.store');

// Career job listing and detail routes are temporarily disabled. Existing data and controller are retained.
Route::get('/members', [MemberDirectoryController::class, 'index'])->name('members.index');
Route::get('/members/{member}', [MemberDirectoryController::class, 'show'])->whereNumber('member')->name('members.show');

// The approved catalog is the public exam simulator page, including the existing PMP URL.
// Browsing needs no question-bank query or entitlement check.
Route::get('/simulators', [PmpPublicPageController::class, 'catalog'])->middleware(EnforceModuleAccess::class.':exam_browse')->name('simulators.browse');
Route::redirect('/exam-simulator', ApplicationPath::url('/exam-simulator/pmp'))->name('simulators.catalog');
Route::get('/exam-simulator/pmp', [PmpPublicPageController::class, 'catalog'])->middleware(EnforceModuleAccess::class.':exam_browse')->name('exams.pmp.catalog');

// Keep the administrator-configured PMP samples and legacy exam landing accessible
// from the catalog's PMP detail actions. Signed-in members continue to be redirected
// to their authorized exam flow from this dedicated details page.
Route::get('/exam-simulator/pmp/details', [PmpPublicPageController::class, 'details'])->middleware(EnforceModuleAccess::class.':exam_browse')->name('exams.pmp.public');
// Public status pages only; actual simulator APIs remain member/entitlement protected.
Route::get('/simulators/project', SimulatorPreviewController::class)->name('simulators.project.public');
Route::get('/simulators/scrum', [ScrumSimulatorController::class, 'preview'])->middleware(EnforceModuleAccess::class.':exam_browse')->name('simulators.scrum.public');
// Preview cards have accurate destinations without creating additional data queries.
Route::get('/simulators/business-analysis', SimulatorPreviewController::class)->name('simulators.business-analysis.public');
Route::get('/simulators/capm', SimulatorPreviewController::class)->name('simulators.capm.public');
Route::get('/simulators/pmi-acp', SimulatorPreviewController::class)->name('simulators.pmi-acp.public');

Route::middleware(['auth', 'pm.member', 'verified'])->group(function () {
    Route::get('/join/complete', [OnboardingController::class, 'complete'])->name('join.complete');
    Route::get('/join/step/3', [OnboardingController::class, 'plan'])->name('join.plan');
    Route::post('/join/step/3', [OnboardingController::class, 'choosePlan'])->middleware('throttle:10,1')->block(15, 15)->name('join.plan.save');
    Route::get('/dashboard', DashboardController::class)->middleware(FeedPerformanceTiming::class)->name('dashboard');

    Route::get('/dashboard/features/{feature}', AccountFeatureController::class)->middleware(EnforceModuleAccess::class.':account_feature')->name('dashboard.features');
});

// Administrator notifications use the same user-scoped controller, but an independent admin route.
Route::middleware(['auth', 'pm.admin', 'verified', 'throttle:60,1'])->prefix(ApplicationPath::ADMIN_PREFIX.'/notifications')->name('admin.notifications.')->group(function (): void {
    $controller = NotificationController::class;
    Route::get('/feed', [$controller, 'index'])->name('feed');
    Route::post('/read-all', [$controller, 'readAll'])->name('read-all');
    Route::post('/{notification}/read', [$controller, 'read'])->whereUuid('notification')->name('read');
});

// Authenticated, member-scoped notifications have their own rate-limit bucket.
Route::middleware(['auth', 'pm.member', 'verified', 'pm.onboarded', 'throttle:60,1,member-notifications:'])
    ->prefix('notifications')->name('notifications.')->group(function (): void {
        $controller = NotificationController::class;
        Route::get('/feed', [$controller, 'index'])->name('feed');
        Route::post('/read-all', [$controller, 'readAll'])->name('read-all');
        Route::post('/{notification}/read', [$controller, 'read'])->whereUuid('notification')->name('read');
    });

Route::middleware(['auth', 'pm.member', 'verified', 'pm.onboarded'])->group(function () {
    Route::get('/interview-preparation', [InterviewController::class, 'index'])->middleware(EnforceModuleAccess::class.':interview')->name('interview.index');
    Route::post('/interview-preparation/preview', [InterviewController::class, 'preview'])->middleware('throttle:10,1')->block(15, 10)->name('interview.preview');
    Route::post('/interview-preparation/jd-text', [InterviewController::class, 'jdText'])->middleware('throttle:10,1')->name('interview.jd-text');
    Route::post('/interview-preparation/start', [InterviewController::class, 'start'])->middleware('throttle:10,1')->block(15, 10)->name('interview.start');
    Route::get('/interview-preparation/sessions/{session}', [InterviewController::class, 'practice'])->whereNumber('session')->name('interview.practice');
    Route::post('/interview-preparation/sessions/{session}/answer', [InterviewController::class, 'submit'])->middleware('throttle:15,1')->whereNumber('session')->middleware(EnforceModuleAccess::class.':interview_feedback')->name('interview.answer');
    Route::get('/interview-preparation/sessions/{session}/answers/{position}', [InterviewController::class, 'answerStatus'])->middleware('throttle:60,1')->whereNumber('session')->whereNumber('position')->name('interview.answer.status');
    Route::delete('/interview-preparation/sessions/{session}/answers/{position}', [InterviewController::class, 'retry'])->middleware('throttle:15,1')->whereNumber('session')->whereNumber('position')->middleware(EnforceModuleAccess::class.':interview_feedback')->name('interview.answer.retry');
    Route::post('/interview-preparation/sessions/{session}/finish', [InterviewController::class, 'finish'])->middleware('throttle:10,1')->whereNumber('session')->name('interview.finish');
    Route::get('/interview-preparation/results', [InterviewController::class, 'results'])->middleware(EnforceModuleAccess::class.':interview_results')->middleware(EnforceModuleAccess::class.':interview')->name('interview.results');
    Route::get('/interview-preparation/results/{session}', [InterviewController::class, 'results'])->whereNumber('session')->middleware(EnforceModuleAccess::class.':interview_results')->middleware(EnforceModuleAccess::class.':interview')->name('interview.results.show');

    Route::get('/exams/scrum', ScrumSimulatorController::class)->middleware(EnforceModuleAccess::class.':exam_workspace')->name('exams.scrum.index');
    Route::get('/exams/pmp/enter', [PmpExamController::class, 'entry'])->middleware(EnforceModuleAccess::class.':exam_browse')->name('exams.pmp.entry');
    Route::get('/exams/pmp/sample', [PmpPublicPageController::class, 'details'])->middleware(EnforceModuleAccess::class.':exam_sample')->name('exams.pmp.sample');
    Route::get('/exams/pmp', [PmpExamController::class, 'index'])->middleware(EnforceModuleAccess::class.':exam_workspace')->name('exams.pmp.index');
    Route::get('/exams/pmp/ai-usage', PmpAiUsageController::class)
        ->middleware('throttle:30,1')->middleware(EnforceModuleAccess::class.':wallet')->name('exams.pmp.ai-usage');
    Route::get('/exams/pmp/history', [PmpExamController::class, 'history'])->middleware('throttle:30,1')->middleware(EnforceModuleAccess::class.':exam_analytics')->name('exams.pmp.history');
    Route::put('/exams/pmp/target-date', [PmpExamController::class, 'updateTargetDate'])->middleware('throttle:20,1')->middleware(EnforceModuleAccess::class.':exam_browse')->name('exams.pmp.target-date');
    Route::get('/exams/pmp/start-options', [PmpExamController::class, 'startOptions'])->middleware('throttle:30,1')->middleware(EnforceModuleAccess::class.':exam_browse')->name('exams.pmp.start-options');
    Route::post('/exams/pmp/start', [PmpExamController::class, 'start'])->middleware('throttle:pmp-exam-start')->middleware(EnforceModuleAccess::class.':exam_browse')->name('exams.pmp.start');
    Route::get('/exams/pmp/attempts/{attempt}', [PmpExamController::class, 'take'])->whereNumber('attempt')->name('exams.pmp.take');
    Route::get('/exams/pmp/attempts/{attempt}/question-batch', [PmpExamController::class, 'questionBatch'])->middleware('throttle:pmp-exam-question-batch')->whereNumber('attempt')->name('exams.pmp.question-batch');
    Route::put('/exams/pmp/attempts/{attempt}/answer', [PmpExamController::class, 'answer'])->middleware('throttle:120,1')->whereNumber('attempt')->name('exams.pmp.answer');
    Route::post('/exams/pmp/attempts/{attempt}/submit', [PmpExamController::class, 'submit'])->middleware('throttle:pmp-exam-submit')->whereNumber('attempt')->name('exams.pmp.submit');
    Route::get('/exams/pmp/attempts/{attempt}/result', [PmpExamController::class, 'result'])->whereNumber('attempt')->name('exams.pmp.result');
    Route::get('/exams/pmp/attempts/{attempt}/review', [PmpExamController::class, 'review'])->whereNumber('attempt')->middleware(EnforceModuleAccess::class.':exam_review')->name('exams.pmp.review');
    Route::get('/exams/pmp/attempts/{attempt}/questions/{question}/ai-chat',
        [PmpQuestionChatController::class, 'show'])
        ->middleware('throttle:30,1')->whereNumber('attempt')->whereNumber('question')->middleware(EnforceModuleAccess::class.':exam_ai')->name('exams.pmp.ai-chat');
    Route::post('/exams/pmp/attempts/{attempt}/questions/{question}/ai-help', [PmpExamController::class, 'aiHelp'])
        ->middleware('throttle:5,1')->whereNumber('attempt')->whereNumber('question')->middleware(EnforceModuleAccess::class.':exam_ai')->name('exams.pmp.ai-help');
    // Member workspace aliases reuse the public page queries and React components.
    // The public routes remain available to visitors and members.
    Route::get('/dashboard/learning', [LearningController::class, 'index'])->middleware(EnforceModuleAccess::class.':learning_catalog')->name('dashboard.learning.index');
    Route::get('/dashboard/learning/courses/{course}', [DemoCourseController::class, 'show'])->middleware(EnforceModuleAccess::class.':course_browse')->name('dashboard.learning.courses.show');
    Route::get('/dashboard/learning/my-learning', [CourseLearningController::class, 'index'])->middleware(EnforceModuleAccess::class.':learning_progress')->name('dashboard.learning.my-learning');
    Route::get('/dashboard/learning/certificates', [CourseLearningController::class, 'certificates'])->middleware(EnforceModuleAccess::class.':certificate')->name('dashboard.learning.certificates');
    Route::get('/dashboard/learning/courses/{course}/lessons/{lesson}', [CourseLearningController::class, 'show'])->whereNumber('lesson')->name('dashboard.learning.courses.lesson');
    Route::get('/learning/certificates/{reference}', [CourseLearningController::class, 'certificate'])->whereUuid('reference')->middleware(EnforceModuleAccess::class.':certificate')->name('learning.certificate.show');
    Route::get('/dashboard/learning/certificates/{reference}', [CourseLearningController::class, 'certificate'])->whereUuid('reference')->middleware(EnforceModuleAccess::class.':certificate')->name('dashboard.learning.certificate.show');
    Route::get('/learning/courses/{course}/earlier/{key}', [CourseLearningController::class, 'earlier'])->where('key', '[a-f0-9]{64}')->name('learning.courses.earlier');
    Route::get('/learning/courses/{course}/lessons/{lesson}/image', [CourseLearningController::class, 'image'])->whereNumber('lesson')->name('learning.courses.lesson.image');
    Route::post('/learning/courses/{course}/lessons/{lesson}/complete', [CourseLearningController::class, 'complete'])->whereNumber('lesson')->middleware('throttle:course-lesson-write')->middleware(EnforceModuleAccess::class.':learning_progress')->name('learning.courses.lesson.complete');
    Route::post('/learning/courses/{course}/lessons/{lesson}/notes', [CourseLearningController::class, 'notes'])->whereNumber('lesson')->middleware('throttle:course-lesson-write')->middleware(EnforceModuleAccess::class.':learning_progress')->name('learning.courses.lesson.notes');
    Route::post('/learning/courses/{course}/lessons/{lesson}/check', [CourseLearningController::class, 'check'])->whereNumber('lesson')->middleware('throttle:course-lesson-write')->name('learning.courses.lesson.check');
    Route::post('/learning/courses/{course}/lessons/{lesson}/interact', [CourseLearningController::class, 'interact'])->whereNumber('lesson')->middleware('throttle:course-lesson-interaction')->name('learning.courses.lesson.interact');
    Route::post('/dashboard/learning/courses/{course}/enroll', [DemoCourseController::class, 'enroll'])->middleware('throttle:20,1')->middleware(EnforceModuleAccess::class.':course_browse')->name('dashboard.learning.courses.enroll');
    Route::get('/dashboard/daily-challenge', [ScenarioController::class, 'index'])->middleware(EnforceModuleAccess::class.':daily')->name('dashboard.scenarios.index');
    Route::get('/dashboard/daily-challenge/{scenario:slug}', [ScenarioController::class, 'show'])->middleware(EnforceModuleAccess::class.':daily')->name('dashboard.scenarios.show');
    Route::get('/activity-log', [ActivityLogController::class, 'index'])->middleware(EnforceModuleAccess::class.':activity')->name('activity-log.index');
    Route::get('/activity-log/entries', [ActivityLogController::class, 'entries'])->middleware('throttle:30,1,member-activity-entries:')->name('activity-log.entries');
    Route::delete('/activity-log/history', [ActivityLogController::class, 'clear'])->middleware('throttle:5,1,member-activity-clear:')->name('activity-log.clear');
    Route::get('/saved-posts', SavedPostsController::class)->middleware(EnforceModuleAccess::class.':community')->name('saved-posts.index');
    Route::get('/saved-courses', [DemoCourseController::class, 'saved'])->middleware(EnforceModuleAccess::class.':course_browse')->name('saved-courses.index');
    Route::get('/members/mention-suggestions', [MemberDirectoryController::class, 'mentionSuggestions'])->middleware('throttle:120,1')->middleware(EnforceModuleAccess::class.':community')->name('members.mention-suggestions');
    Route::post('/members/{member}/follow', [MemberDirectoryController::class, 'follow'])->middleware('throttle:30,1')->whereNumber('member')->middleware(EnforceModuleAccess::class.':community')->name('members.follow');
    Route::delete('/members/{member}/follow', [MemberDirectoryController::class, 'unfollow'])->whereNumber('member')->name('members.unfollow');
    Route::get('/membership', [TemporaryMembershipController::class, 'index'])->name('membership.index');
    Route::get('/dashboard/resume-assistant', \App\Http\Controllers\Account\ResumeAssistantController::class)->middleware(\App\Http\Middleware\EnforceModuleAccess::class.':resume')->name('member.resume-assistant');
    Route::get('/dashboard/resume-assistant/templates/{template}/assets/{asset}', [\App\Http\Controllers\Admin\ResumeTemplateController::class, 'asset'])->where('template', 'custom-[a-f0-9]{24}')->whereIn('asset', ['thumbnail', 'sample'])->middleware(\App\Http\Middleware\EnforceModuleAccess::class.':resume')->name('member.resume-assistant.template.asset');
    Route::post('/dashboard/resume-assistant/export', [\App\Http\Controllers\Account\ResumeAssistantController::class, 'export'])->middleware('throttle:resume-assistant-export')->middleware(\App\Http\Middleware\EnforceModuleAccess::class.':resume')->name('member.resume-assistant.export');
    Route::post('/dashboard/resume-assistant/extract', [\App\Http\Controllers\Account\ResumeAssistantController::class, 'extract'])->middleware('throttle:resume-assistant-extract')->middleware(\App\Http\Middleware\EnforceModuleAccess::class.':resume')->name('member.resume-assistant.extract');
    Route::get('/dashboard/resume-assistant/extract/{id}', [\App\Http\Controllers\Account\ResumeAssistantController::class, 'extractionStatus'])->whereUuid('id')->middleware('throttle:60,1,resume-import-status:')->middleware(\App\Http\Middleware\EnforceModuleAccess::class.':resume')->name('member.resume-assistant.extract.status');
    Route::get('/dashboard/resume-assistant/history', [\App\Http\Controllers\Account\ResumeAssistantController::class, 'history'])->middleware('throttle:60,1,resume-history:')->middleware(\App\Http\Middleware\EnforceModuleAccess::class.':resume')->name('member.resume-assistant.history');
    Route::get('/dashboard/resume-assistant/history/{version}', [\App\Http\Controllers\Account\ResumeAssistantController::class, 'historyVersion'])->whereNumber('version')->middleware('throttle:60,1,resume-history:')->middleware(\App\Http\Middleware\EnforceModuleAccess::class.':resume')->name('member.resume-assistant.history.show');
    Route::delete('/dashboard/resume-assistant/history', [\App\Http\Controllers\Account\ResumeAssistantController::class, 'clearHistory'])->middleware('throttle:60,1,resume-history:')->middleware(\App\Http\Middleware\EnforceModuleAccess::class.':resume')->name('member.resume-assistant.history.clear');
    Route::put('/dashboard/resume-assistant/layout', [\App\Http\Controllers\Account\ResumeAssistantController::class, 'saveLayout'])->middleware('throttle:60,1,resume-layout:')->middleware(\App\Http\Middleware\EnforceModuleAccess::class.':resume')->name('member.resume-assistant.layout');
    Route::delete('/dashboard/resume-assistant/draft', [\App\Http\Controllers\Account\ResumeAssistantController::class, 'destroyDraft'])->middleware('throttle:10,1,resume-draft-delete:')->middleware(\App\Http\Middleware\EnforceModuleAccess::class.':resume')->name('member.resume-assistant.draft.destroy');
    Route::post('/dashboard/resume-assistant', [\App\Http\Controllers\Account\ResumeAssistantController::class, 'save'])->middleware(['throttle:15,1', \App\Http\Middleware\SyncProfileCompletionReward::class])->middleware(\App\Http\Middleware\EnforceModuleAccess::class.':resume')->name('member.resume-assistant.save');
    Route::get('/help-center/guides', [\App\Http\Controllers\Account\SupportController::class, 'guides'])->middleware(\App\Http\Middleware\EnforceModuleAccess::class.':help')->name('support.guides');
    Route::get('/help-center/contact', [\App\Http\Controllers\Account\SupportController::class, 'create'])->middleware(\App\Http\Middleware\EnforceModuleAccess::class.':help')->name('support.create');
    Route::post('/help-center/requests', [\App\Http\Controllers\Account\SupportController::class, 'store'])->middleware('throttle:support-submit')->middleware(\App\Http\Middleware\EnforceModuleAccess::class.':help')->name('support.store');
    Route::get('/help-center/requests', [\App\Http\Controllers\Account\SupportController::class, 'index'])->middleware(\App\Http\Middleware\EnforceModuleAccess::class.':help')->name('support.index');
    Route::get('/help-center/requests/{ticket}', [\App\Http\Controllers\Account\SupportController::class, 'show'])->whereNumber('ticket')->middleware(\App\Http\Middleware\EnforceModuleAccess::class.':help')->name('support.show');
    Route::get('/help-center/requests/{ticket}/screenshot', [\App\Http\Controllers\Account\SupportController::class, 'screenshot'])->whereNumber('ticket')->middleware(\App\Http\Middleware\EnforceModuleAccess::class.':help')->name('support.screenshot');
    Route::get('/dashboard/resume-assistant', ResumeAssistantController::class)->middleware(EnforceModuleAccess::class.':resume')->name('member.resume-assistant');
    Route::get('/dashboard/resume-assistant/templates/{template}/assets/{asset}', [ResumeTemplateController::class, 'asset'])->where('template', 'custom-[a-f0-9]{24}')->whereIn('asset', ['thumbnail', 'sample'])->middleware(EnforceModuleAccess::class.':resume')->name('member.resume-assistant.template.asset');
    Route::post('/dashboard/resume-assistant/export', [ResumeAssistantController::class, 'export'])->middleware('throttle:resume-assistant-export')->middleware(EnforceModuleAccess::class.':resume')->name('member.resume-assistant.export');
    Route::post('/dashboard/resume-assistant/extract', [ResumeAssistantController::class, 'extract'])->middleware('throttle:resume-assistant-extract')->middleware(EnforceModuleAccess::class.':resume')->name('member.resume-assistant.extract');
    Route::get('/dashboard/resume-assistant/extract/{id}', [ResumeAssistantController::class, 'extractionStatus'])->whereUuid('id')->middleware('throttle:60,1,resume-import-status:')->middleware(EnforceModuleAccess::class.':resume')->name('member.resume-assistant.extract.status');
    Route::post('/dashboard/resume-assistant', [ResumeAssistantController::class, 'save'])->middleware(['throttle:15,1', SyncProfileCompletionReward::class])->middleware(EnforceModuleAccess::class.':resume')->name('member.resume-assistant.save');
    Route::get('/help-center/guides', [SupportController::class, 'guides'])->middleware(EnforceModuleAccess::class.':help')->name('support.guides');
    Route::get('/help-center/contact', [SupportController::class, 'create'])->middleware(EnforceModuleAccess::class.':help')->name('support.create');
    Route::post('/help-center/requests', [SupportController::class, 'store'])->middleware('throttle:support-submit')->middleware(EnforceModuleAccess::class.':help')->name('support.store');
    Route::get('/help-center/requests', [SupportController::class, 'index'])->middleware(EnforceModuleAccess::class.':help')->name('support.index');
    Route::get('/help-center/requests/{ticket}', [SupportController::class, 'show'])->whereNumber('ticket')->middleware(EnforceModuleAccess::class.':help')->name('support.show');
    Route::get('/help-center/requests/{ticket}/screenshot', [SupportController::class, 'screenshot'])->whereNumber('ticket')->middleware(EnforceModuleAccess::class.':help')->name('support.screenshot');

    Route::post('/membership/temporary', [TemporaryMembershipController::class, 'update'])->middleware('throttle:membership-switch')->name('membership.temporary');
    Route::post('/learning/courses/{course}/enroll', [DemoCourseController::class, 'enroll'])->middleware('throttle:20,1')->middleware(EnforceModuleAccess::class.':course_browse')->name('learning.courses.enroll');
    Route::post('/learning/courses/{course}/save', [DemoCourseController::class, 'save'])->middleware('throttle:30,1')->middleware(EnforceModuleAccess::class.':course_browse')->name('learning.courses.save');
    Route::delete('/learning/courses/{course}/save', [DemoCourseController::class, 'unsave'])->name('learning.courses.unsave');
    Route::put('/learning/courses/{course}/recommendation', [DemoCourseController::class, 'recommend'])->middleware('throttle:30,1,course-recommendation:')->middleware(EnforceModuleAccess::class.':course_browse')->name('learning.courses.recommendation');
    Route::post('/learning/courses/{course}/practice/start', [CoursePracticeController::class, 'start'])->middleware('throttle:10,1')->name('learning.courses.practice.start');
    Route::get('/learning/courses/{course}/practice/{attempt}', [CoursePracticeController::class, 'take'])->whereNumber('attempt')->name('learning.courses.practice.take');
    Route::put('/learning/courses/{course}/practice/{attempt}/answer', [CoursePracticeController::class, 'answer'])->middleware('throttle:120,1')->whereNumber('attempt')->name('learning.courses.practice.answer');
    Route::post('/learning/courses/{course}/practice/{attempt}/submit', [CoursePracticeController::class, 'submit'])->middleware('throttle:15,1')->whereNumber('attempt')->name('learning.courses.practice.submit');
    Route::get('/learning/courses/{course}/practice/{attempt}/result', [CoursePracticeController::class, 'result'])->whereNumber('attempt')->name('learning.courses.practice.result');
    Route::post('/learning/courses/{course}/reviews/{review}/replies', [\App\Http\Controllers\Learning\CourseReviewReplyController::class, 'store'])->whereNumber('review')->middleware('throttle:20,1,course-review-reply:')->middleware(EnforceModuleAccess::class.':course_qa')->name('learning.courses.reviews.replies.store');
    Route::delete('/learning/courses/{course}/reviews/{review}/replies/{reply}', [\App\Http\Controllers\Learning\CourseReviewReplyController::class, 'destroy'])->whereNumber(['review', 'reply'])->middleware('throttle:20,1,course-review-reply:')->middleware(EnforceModuleAccess::class.':course_qa')->name('learning.courses.reviews.replies.destroy');
    Route::post('/content-reactions/{target}/{id}', [\App\Http\Controllers\Community\ContentReactionController::class, 'store'])->whereIn('target', \App\Http\Controllers\Community\ContentReactionController::TARGETS)->whereNumber('id')->middleware('throttle:60,1,content-reaction:')->name('content-reactions.store');
    Route::delete('/content-reactions/{target}/{id}', [\App\Http\Controllers\Community\ContentReactionController::class, 'destroy'])->whereIn('target', \App\Http\Controllers\Community\ContentReactionController::TARGETS)->whereNumber('id')->middleware('throttle:60,1,content-reaction:')->name('content-reactions.destroy');
    Route::post('/comment-images', [\App\Http\Controllers\Community\CommentImageController::class, 'store'])->middleware('throttle:20,1,comment-image:')->name('comment-images.store');
    Route::post('/learning/courses/{course}/reviews', [CourseReviewController::class, 'store'])->middleware('throttle:20,1,course-review:')->middleware(EnforceModuleAccess::class.':course_qa')->name('learning.courses.reviews.store');
    Route::delete('/learning/courses/{course}/reviews', [CourseReviewController::class, 'destroy'])->middleware('throttle:20,1,course-review:')->middleware(EnforceModuleAccess::class.':course_qa')->name('learning.courses.reviews.destroy');
    Route::get('/learning/courses/{course}/resources/{resource}', [CourseResourceController::class, 'open'])->middleware('throttle:40,1')->whereNumber('resource')->name('learning.courses.resources.open');
    Route::get('/learning/skills-check', [LearningController::class, 'skillsCheck'])->middleware(EnforceModuleAccess::class.':course_browse')->name('learning.skills-check');
    Route::get('/learning/starting-point-result', [LearningController::class, 'startingPointResult'])->middleware(EnforceModuleAccess::class.':course_browse')->name('learning.starting-point-result');
    Route::get('/learning/{path}', [LearningController::class, 'show'])->middleware(EnforceModuleAccess::class.':course_browse')->name('learning.path');
    Route::get('/learning/{path}/modules/{module}/activities/{activity}', [LearningController::class, 'activity'])->middleware(EnforceModuleAccess::class.':course_browse')->name('learning.activity');
    Route::post('/learning/{path}/save', [LearningController::class, 'save'])->middleware('throttle:30,1')->middleware(EnforceModuleAccess::class.':course_browse')->name('learning.save');
    Route::delete('/learning/{path}/save', [LearningController::class, 'unsave'])->name('learning.unsave');
    Route::post('/learning/{path}/modules/{module}/activities/{activity}/check', [LearningController::class, 'check'])->middleware('throttle:30,1')->middleware(EnforceModuleAccess::class.':course_browse')->name('learning.check');
    Route::post('/learning/{path}/modules/{module}/activities/{activity}/complete', [LearningController::class, 'complete'])->middleware('throttle:30,1')->middleware(EnforceModuleAccess::class.':course_browse')->name('learning.complete');

    Route::post('/posts', [PostController::class, 'store'])->middleware('throttle:10,1,community-post-submit:')->middleware(EnforceModuleAccess::class.':community')->name('posts.store');
    Route::patch('/posts/{post}', [PostManagementController::class, 'update'])->middleware('throttle:20,1,community-post-edit:')->middleware(EnforceModuleAccess::class.':community')->name('posts.update');
    Route::delete('/posts/{post}', [PostManagementController::class, 'destroy'])->middleware('throttle:20,1,community-post-delete:')->name('posts.destroy');
    Route::post('/posts/{post}/mute', [PostManagementController::class, 'mute'])->middleware('throttle:30,1,community-post-mute:')->name('posts.mute');
    Route::post('/posts/{post}/hide', [PostManagementController::class, 'hide'])->middleware('throttle:30,1,community-post-hide:')->name('posts.hide');
    Route::delete('/posts/{post}/hide', [PostManagementController::class, 'unhide'])->middleware('throttle:30,1,community-post-hide:')->name('posts.unhide');
    Route::post('/posts/{post}/report', [PostManagementController::class, 'report'])->middleware('throttle:10,1,community-report:')->name('posts.report');
    Route::post('/posts/{post}/poll-votes', [PostPollController::class, 'vote'])->middleware('throttle:30,1,community-poll-vote:')->middleware(EnforceModuleAccess::class.':community')->name('posts.poll-vote');
    Route::get('/community/post-options', [ConversationControlController::class, 'options'])->middleware('throttle:60,1')->middleware(EnforceModuleAccess::class.':community')->name('growth.community.options');
    Route::patch('/posts/{post}/discussion-settings', [ConversationControlController::class, 'close'])->middleware('throttle:30,1,community-controls:')->middleware(EnforceModuleAccess::class.':community')->name('growth.community.closed');
    Route::patch('/posts/{post}/comments/{comment}/highlight', [ConversationControlController::class, 'highlight'])->middleware('throttle:30,1,community-controls:')->middleware(EnforceModuleAccess::class.':community')->name('growth.community.highlight');
    Route::patch('/posts/{post}/comments/{comment}', [ConversationControlController::class, 'edit'])->middleware('throttle:30,1,community-controls:')->middleware(EnforceModuleAccess::class.':community')->name('growth.community.edit');
    Route::post('/posts/{post}/comments', [PostInteractionController::class, 'comment'])->middleware('throttle:20,1,community-comment-write:')->middleware(EnforceModuleAccess::class.':community')->name('posts.comments');
    Route::post('/posts/{post}/comments/{comment}/report', [PostInteractionController::class, 'reportComment'])->middleware('throttle:10,1,community-report:')->name('comments.report');
    Route::delete('/posts/{post}/comments/{comment}', [PostInteractionController::class, 'destroyComment'])->middleware('throttle:20,1,community-comment-delete:')->name('comments.destroy');
    Route::post('/posts/{post}/comments/{comment}/like', [PostInteractionController::class, 'toggleCommentLike'])->middleware('throttle:60,1,community-comment-reaction:')->middleware(EnforceModuleAccess::class.':community')->name('comments.like');
    Route::post('/posts/{post}/comments/{comment}/reactions', [PostInteractionController::class, 'reactToComment'])->middleware('throttle:60,1,community-comment-reaction:')->middleware(EnforceModuleAccess::class.':community')->name('comments.reactions');
    Route::delete('/posts/{post}/comments/{comment}/reactions', [PostInteractionController::class, 'unreactToComment'])->middleware('throttle:60,1,community-comment-reaction:')->name('comments.reactions.remove');
    Route::post('/posts/{post}/reactions', [PostInteractionController::class, 'react'])->middleware('throttle:60,1,community-post-reaction:')->middleware(EnforceModuleAccess::class.':community')->name('posts.reactions');
    Route::delete('/posts/{post}/reactions', [PostInteractionController::class, 'unreact'])->middleware('throttle:60,1,community-post-reaction:')->name('posts.reactions.remove');
    Route::post('/posts/{post}/save', [PostInteractionController::class, 'save'])->middleware(EnforceModuleAccess::class.':community')->name('posts.save');
    Route::delete('/posts/{post}/save', [PostInteractionController::class, 'unsave'])->name('posts.unsave');
    Route::delete('/scenarios/{scenario}/responses/{response}', [ScenarioController::class, 'destroyResponse'])->middleware('throttle:20,1,challenge-answer-delete:')->name('scenarios.responses.destroy');
    Route::put('/scenarios/{scenario}/response-draft', [ScenarioController::class, 'draft'])->middleware('throttle:60,1')->middleware(EnforceModuleAccess::class.':daily')->name('scenarios.draft');
    Route::post('/scenarios/{scenario}/responses', [ScenarioController::class, 'respond'])->middleware('throttle:10,1')->middleware(EnforceModuleAccess::class.':daily')->name('scenarios.responses');
    Route::post('/scenarios/{scenario}/bookmark', [ScenarioReactionController::class, 'bookmark'])->middleware(EnforceModuleAccess::class.':daily')->name('scenarios.bookmark');
    Route::delete('/scenarios/{scenario}/bookmark', [ScenarioReactionController::class, 'unbookmark'])->name('scenarios.bookmark.remove');
    Route::post('/scenarios/{scenario}/reactions', [ScenarioReactionController::class, 'reactToScenario'])->middleware('throttle:60,1')->middleware(EnforceModuleAccess::class.':daily')->name('scenarios.reactions');
    Route::delete('/scenarios/{scenario}/reactions', [ScenarioReactionController::class, 'unreactToScenario'])->middleware('throttle:60,1')->name('scenarios.reactions.remove');
    Route::post('/scenarios/{scenario}/responses/{response}/reactions', [ScenarioReactionController::class, 'reactToResponse'])->middleware('throttle:60,1')->middleware(EnforceModuleAccess::class.':daily')->name('scenarios.responses.reactions');
    Route::delete('/scenarios/{scenario}/responses/{response}/reactions', [ScenarioReactionController::class, 'unreactToResponse'])->middleware('throttle:60,1')->name('scenarios.responses.reactions.remove');
});

require __DIR__.'/settings.php';

// Standalone authenticated JSON contracts for background AI interactions. No public API mirror.
Route::middleware(['auth', 'pm.member', 'verified', 'pm.onboarded', 'throttle:60,1'])
    ->prefix('ai')->name('ai.')->group(function (): void {
        Route::get('/features', [AiRequestController::class, 'features'])->name('features');
        Route::get('/lesson-session', LessonAiSessionController::class)->withoutMiddleware('throttle:60,1')->middleware('throttle:member-ai-session')->name('lesson-session');
        Route::get('/wallet', [AiWalletController::class, 'show'])->middleware(EnforceModuleAccess::class.':wallet')->name('wallet');
        Route::get('/wallet/ledger', [AiWalletController::class, 'ledger'])->middleware(EnforceModuleAccess::class.':wallet')->name('ledger');
        Route::get('/limits', [AiWalletController::class, 'limits'])->middleware(EnforceModuleAccess::class.':wallet')->name('limits');
        Route::get('/usage', [AiRequestController::class, 'history'])->middleware(EnforceModuleAccess::class.':wallet')->name('usage');
        Route::post('/requests', [AiRequestController::class, 'store'])
            ->withoutMiddleware('throttle:60,1')->middleware('throttle:member-ai-submit')->name('requests.store');
        Route::get('/requests/{uuid}', [AiRequestController::class, 'show'])
            ->whereUuid('uuid')->withoutMiddleware('throttle:60,1')->middleware('throttle:member-ai-status')->name('requests.show');
        Route::get('/conversations', [AiConversationController::class, 'index'])->name('conversations.index');
        Route::get('/conversations/{conversation}', [AiConversationController::class, 'show'])
            ->whereNumber('conversation')->name('conversations.show');
        Route::post('/conversations/{conversation}/messages', [AiConversationController::class, 'message'])
            ->whereNumber('conversation')->withoutMiddleware('throttle:60,1')->middleware('throttle:member-ai-submit')->name('conversations.messages');
        Route::get('/resume-drafts', [AiResumeDraftController::class, 'index'])
            ->name('resume-drafts.index');
        Route::post('/resume-drafts/{draft}/approve', [AiResumeDraftController::class, 'approve'])
            ->whereNumber('draft')->name('resume-drafts.approve');
        Route::delete('/resume-drafts/{draft}', [AiResumeDraftController::class, 'discard'])
            ->whereNumber('draft')->name('resume-drafts.discard');
        Route::post('/resumes/{resume}/revoke-consent', [AiResumeDraftController::class, 'revokeConsent'])
            ->whereNumber('resume')->name('resumes.revoke-consent');
        Route::delete('/conversations/{conversation}', [AiConversationController::class, 'destroy'])
            ->whereNumber('conversation')->name('conversations.destroy');
    });

Route::middleware(['auth', 'pm.admin', 'verified', 'throttle:60,1'])
    ->prefix(ApplicationPath::ADMIN_PREFIX.'/ai')->name('admin.ai.')->group(function (): void {
        $management = AiManagementController::class;
        $limits = AiQuotaAdminController::class;
        $editorial = AiEditorialController::class;
        $credits = AiCreditAdminController::class;
        Route::get('/', [$management, 'index'])->name('index');
        $workspace = AiWorkspaceController::class;
        Route::redirect('/workspace', ApplicationPath::url('/admin/ai/workspace/overview'))->name('workspace');
        Route::get('/workspace/{section}', [$workspace, 'index'])->whereIn('section', AiWorkspaceController::PAGES)->name('workspace.section');
        Route::post('/workspace/providers', [$workspace, 'saveProvider'])->name('workspace.providers.create');
        Route::put('/workspace/providers/{id}', [$workspace, 'saveProvider'])->whereNumber('id')->name('workspace.providers.update');
        Route::get('/workspace/image-connection', [$workspace, 'imageConnection'])->name('workspace.image.options');
        Route::put('/workspace/image-connection', [$workspace, 'saveImageConnection'])->withoutMiddleware('throttle:60,1')->middleware('throttle:admin-ai-workspace-test')->name('workspace.image.save');
        Route::delete('/workspace/credentials/{id}', [$workspace, 'deleteKey'])->whereNumber('id')->name('workspace.credentials.delete');
        Route::post('/workspace/credentials', [$workspace, 'saveKey'])->name('workspace.credentials.create');
        Route::post('/workspace/connect', [$workspace, 'prepareGuidedConnection'])->name('workspace.connect.prepare');
        Route::post('/workspace/connect/{token}/test/{step}', [$workspace, 'testGuidedConnection'])->whereUuid('token')->whereNumber('step')->withoutMiddleware('throttle:60,1')->middleware('throttle:admin-ai-workspace-test')->name('workspace.connect.test');
        Route::post('/workspace/connect/{token}/finish', [$workspace, 'finishGuidedConnection'])->whereUuid('token')->name('workspace.connect.finish');
        Route::put('/workspace/credentials/{id}', [$workspace, 'saveKey'])->whereNumber('id')->name('workspace.credentials.update');
        Route::post('/workspace/credentials/activate', [$workspace, 'activateKey'])->name('workspace.credentials.activate');
        Route::post('/workspace/credentials/test-and-activate', [$workspace, 'testAndActivateKey'])->withoutMiddleware('throttle:60,1')->middleware('throttle:admin-ai-workspace-test')->name('workspace.credentials.test-and-activate');
        Route::post('/workspace/environment/{slot}/rotate', [$workspace, 'rotateEnvironment'])->withoutMiddleware('throttle:60,1')->middleware('throttle:admin-ai-workspace-test')->name('workspace.environment.rotate');
        Route::post('/workspace/environment/{slot}/test', [$workspace, 'testEnvironment'])->withoutMiddleware('throttle:60,1')->middleware('throttle:admin-ai-workspace-test')->name('workspace.environment.test');
        Route::post('/workspace/credentials/{id}/test', [$workspace, 'testKey'])->whereNumber('id')->withoutMiddleware('throttle:60,1')->middleware('throttle:admin-ai-workspace-test')->name('workspace.credentials.test');
        Route::post('/workspace/credentials/{id}/rotate', [$workspace, 'rotateKey'])->whereNumber('id')->withoutMiddleware('throttle:60,1')->middleware('throttle:admin-ai-workspace-test')->name('workspace.credentials.rotate');
        Route::post('/workspace/models', [$workspace, 'saveModel'])->name('workspace.models.create');
        Route::put('/workspace/models/{id}', [$workspace, 'saveModel'])->whereNumber('id')->name('workspace.models.update');
        Route::get('/workspace/connection/{feature}', [$workspace, 'connectionOptions'])->name('workspace.connection.options');
        Route::put('/workspace/connection/{feature}', [$workspace, 'saveConnectionPrimary'])->name('workspace.connection.save');
        Route::put('/workspace/features/{feature}', [$workspace, 'saveFeatureRoute'])->name('workspace.features.save');
        Route::put('/workspace/assistant-settings/{section}', [$workspace, 'saveAssistantSettings'])->whereIn('section', ['course-assistant', 'resume-assistant', 'interview-assistant'])->name('workspace.assistant-settings.save');
        Route::put('/workspace/budget', [$workspace, 'saveBudget'])->name('workspace.budget.save');

        $translation = \App\Http\Controllers\Admin\AI\TranslationSettingsController::class;
        Route::get('/translation', [$translation, 'index'])->name('translation');
        Route::post('/translation/test', [$translation, 'test'])->middleware('throttle:5,1,translation-ai-test')->name('translation.test');
        Route::post('/translation/activate', [$translation, 'activate'])->name('translation.activate');
        Route::get('/usage', [$management, 'usage'])->name('usage');
        Route::put('/features', [$management, 'saveFeature'])->name('features.save');
        Route::get('/prompts/interview_answer_review', [$management, 'interviewPrompt'])->name('prompts.interview');
        Route::get('/prompts/lesson_ai_assistant', [$management, 'lessonPrompt'])->name('prompts.lesson');
        Route::get('/prompts/career/{feature}', [$management, 'careerPrompt'])->name('prompts.career');
        Route::post('/prompts', [$management, 'publishPrompt'])->name('prompts.publish');
        Route::post('/model-prices', [$management, 'publishPrice'])->name('model-prices.publish');
        $dashboard = AiUsageDashboardController::class;
        $periodLimits = MemberPeriodLimitController::class;
        Route::get('/usage-management/member-directory', [$periodLimits, 'directory'])->middleware('throttle:40,1')->name('usage-management.member-directory');
        Route::get('/usage-management/request-allowances', [$periodLimits, 'show'])->name('usage-management.request-allowances');
        Route::put('/usage-management/request-allowances', [$periodLimits, 'save'])->name('usage-management.request-allowances.save');
        Route::get('/usage-management', [$dashboard, 'index'])->name('usage-management');
        Route::put('/usage-management/feature-limits/{feature}', [$dashboard, 'saveFeatureLimits'])->name('usage-management.feature-limits');
        Route::get('/usage-management/members', [$dashboard, 'members'])
            ->middleware('throttle:20,1')->name('usage-management.members');
        Route::post('/usage-management/members/{user}/sync-allowance', [$dashboard, 'syncAllowance'])->whereNumber('user')->name('usage-management.sync-allowance');
        Route::get('/usage-management/members/{user}', [$dashboard, 'member'])
            ->whereNumber('user')->middleware('throttle:20,1')->name('usage-management.member');
        Route::get('/chat-limits', [$limits, 'index'])->name('chat-limits');
        Route::get('/chat-limits/preview', [$limits, 'preview'])->name('chat-limits.preview');
        Route::post('/chat-limits/policies', [$limits, 'publishPolicy'])->name('chat-limits.policies');
        Route::post('/chat-limits/overrides', [$limits, 'override'])->name('chat-limits.overrides');
        Route::post('/chat-limits/overrides/{override}/revoke', [$limits, 'revokeOverride'])
            ->whereNumber('override')->name('chat-limits.overrides.revoke');
        Route::put('/plan-configuration', [$limits, 'savePlanConfiguration'])->name('plan-configuration');
        Route::put('/usage-management/members/{user}/concurrency', [$limits, 'saveMemberConcurrency'])->whereNumber('user')->name('usage-management.member-concurrency');
        Route::put('/concurrency/plans', [$limits, 'saveConcurrency'])->name('concurrency.plans');
        Route::put('/allowances/plans', [$limits, 'savePlanAllowances'])->name('allowances.plans');
        Route::post('/allowances', [$limits, 'publishAllowance'])->name('allowances');
        $trends = CareerTrendSettingsController::class;
        Route::get('/career-trends/{path?}', function (Request $request, ?string $path = null) {
            return redirect(ApplicationPath::url('/admin/ai/insights'.($path ? '/'.$path : '')).($request->getQueryString() ? '?'.$request->getQueryString() : ''), 301);
        })->where('path', '[a-zA-Z0-9./-]+')->name('career-trends.legacy');
        Route::get('/insights', [$trends, 'index'])->name('career-trends.index');
        Route::get('/insights/dashboard', [$trends, 'dashboard'])->name('career-trends.dashboard');
        Route::get('/insights/create', [$trends, 'create'])->name('career-trends.create');
        $trendWorkspace = CareerTrendWorkspaceController::class;
        Route::get('/insights/drafts', [$trendWorkspace, 'index'])->name('career-trends.drafts');
        Route::post('/insights/drafts/source-test', [$trendWorkspace, 'testFeed'])->middleware('throttle:6,1')->name('career-trends.source-test');
        Route::get('/insights/drafts/source-readiness', [$trendWorkspace, 'sourceReadiness'])->name('career-trends.source-readiness');
        Route::post('/insights/drafts', [$trendWorkspace, 'generate'])->name('career-trends.generate');
        Route::get('/insights/drafts/{draft}', [$trendWorkspace, 'show'])->whereNumber('draft')->name('career-trends.show');
        Route::delete('/insights/drafts/{draft}', [$trendWorkspace, 'destroy'])->whereNumber('draft')->middleware('throttle:20,1')->name('career-trends.destroy');
        Route::post('/insights/drafts/{draft}/retry', [$trendWorkspace, 'retry'])->whereNumber('draft')->name('career-trends.retry');
        Route::post('/insights/drafts/{draft}/release', [$trendWorkspace, 'release'])->whereNumber('draft')->name('career-trends.release');
        Route::get('/insights/drafts/{draft}/cover-preview', [$trendWorkspace, 'coverPreview'])->whereNumber('draft')->name('career-trends.cover-preview');
        Route::post('/insights/drafts/{draft}/cover', [$trendWorkspace, 'cover'])->whereNumber('draft')->name('career-trends.cover');
        Route::put('/insights', [$trends, 'update'])->name('career-trends.update');
        Route::post('/insights/connection-test', [$trends, 'testConnection'])
            ->withoutMiddleware('throttle:60,1')->middleware('throttle:admin-ai-diagnostic')->name('career-trends.connection-test');
        Route::get('/insights/connection-test/{uuid}', [$trends, 'connectionTestStatus'])
            ->whereUuid('uuid')->withoutMiddleware('throttle:60,1')->middleware('throttle:admin-ai-diagnostic-status')->name('career-trends.connection-test.status');
        $featureSettings = FeatureSettingsController::class;
        Route::get('/pmp-settings', [$featureSettings, 'pmp'])->name('pmp-settings.index');
        Route::put('/pmp-settings', [$featureSettings, 'updatePmp'])->name('pmp-settings.update');
        Route::get('/course-assistant-settings', [$featureSettings, 'courseAssistant'])->name('course-assistant-settings.index');
        Route::put('/course-assistant-settings', [$featureSettings, 'updateCourseAssistant'])->name('course-assistant-settings.update');
        Route::put('/course-assistant-settings/course-generation', [$featureSettings, 'updateCourseGeneration'])->middleware('throttle:20,1')->name('course-generation-settings.update');
        Route::post('/course-assistant-settings/course-generation/test', [$featureSettings, 'testCourseGeneration'])
            ->withoutMiddleware('throttle:60,1')->middleware('throttle:admin-ai-diagnostic')->name('course-generation-settings.test');
        Route::post('/feature-connection/{feature}', [$featureSettings, 'connection'])
            ->whereIn('feature', ['daily-challenge', 'daily-challenge-review', 'pmp', 'pmp-followup', 'resume_analyze', 'resume_rewrite', 'resume_extract', 'interview_answer_review', 'lesson_ai_assistant'])->withoutMiddleware('throttle:60,1')->middleware('throttle:admin-ai-diagnostic')->name('feature-connection');
        Route::get('/feature-connection/{feature}/{uuid}', [$featureSettings, 'connectionStatus'])
            ->whereIn('feature', ['daily-challenge', 'daily-challenge-review', 'pmp', 'resume_analyze', 'pmp-followup', 'resume_rewrite', 'interview_answer_review', 'lesson_ai_assistant'])->whereUuid('uuid')->withoutMiddleware('throttle:60,1')->middleware('throttle:admin-ai-diagnostic-status')->name('feature-connection.status');
        $daily = DailyChallengeController::class;
        Route::get('/daily-challenge', [$daily, 'index'])->withoutMiddleware('throttle:60,1')->middleware('throttle:admin-daily-workspace')->name('daily-challenge.index');
        $workspaceDaily = WorkspaceController::class;
        Route::get('/daily-challenge/workspace', [$workspaceDaily, 'index'])->withoutMiddleware('throttle:60,1')->middleware('throttle:admin-daily-workspace')->name('daily-challenge.workspace');
        Route::put('/daily-challenge/workspace/settings', [$workspaceDaily, 'settings'])->withoutMiddleware('throttle:60,1')->middleware('throttle:admin-daily-workspace')->name('daily-challenge.workspace.settings');
        Route::post('/daily-challenge/workspace/image-preview', \App\Http\Controllers\Admin\AI\ImageRulesPreviewController::class)->withoutMiddleware('throttle:60,1')->middleware('throttle:10,1,daily-image-preview')->name('daily-challenge.workspace.image-preview');
        Route::post('/daily-challenge/workspace/drafts', [$workspaceDaily, 'create'])->withoutMiddleware('throttle:60,1')->middleware('throttle:admin-daily-generation')->name('daily-challenge.workspace.create');
        Route::get('/daily-challenge/workspace/drafts/{draft}', [$workspaceDaily, 'show'])->whereNumber('draft')->withoutMiddleware('throttle:60,1')->middleware('throttle:admin-daily-workspace')->name('daily-challenge.workspace.show');
        Route::get('/daily-challenge/workspace/drafts/{draft}/cover-preview', [$workspaceDaily, 'coverPreview'])->whereNumber('draft')->withoutMiddleware('throttle:60,1')->middleware('throttle:admin-daily-workspace')->name('daily-challenge.workspace.cover-preview');
        Route::delete('/daily-challenge/workspace/drafts/{draft}', [$workspaceDaily, 'destroyDraft'])->whereNumber('draft')->withoutMiddleware('throttle:60,1')->middleware('throttle:admin-daily-workspace')->name('daily-challenge.workspace.destroy-draft');
        Route::delete('/daily-challenge/workspace/published/{scenario}', [$workspaceDaily, 'destroyPublished'])->whereNumber('scenario')->withoutMiddleware('throttle:60,1')->middleware('throttle:admin-daily-workspace')->name('daily-challenge.workspace.destroy-published');
        Route::put('/daily-challenge/workspace/drafts/{draft}', [$workspaceDaily, 'edit'])->whereNumber('draft')->withoutMiddleware('throttle:60,1')->middleware('throttle:admin-daily-workspace')->name('daily-challenge.workspace.edit');
        Route::post('/daily-challenge/workspace/drafts/{draft}/approve', [$workspaceDaily, 'approve'])->whereNumber('draft')->withoutMiddleware('throttle:60,1')->middleware('throttle:admin-daily-workspace')->name('daily-challenge.workspace.approve');
        Route::post('/daily-challenge/workspace/drafts/{draft}/retry', [$workspaceDaily, 'retry'])->whereNumber('draft')->withoutMiddleware('throttle:60,1')->middleware('throttle:admin-daily-generation')->name('daily-challenge.workspace.retry');
        Route::post('/daily-challenge/workspace/drafts/{draft}/cover', [$workspaceDaily, 'cover'])->whereNumber('draft')->withoutMiddleware('throttle:60,1')->middleware('throttle:admin-daily-generation')->name('daily-challenge.workspace.cover');
        Route::post('/daily-challenge/workspace/drafts/{draft}/release', [$workspaceDaily, 'release'])->whereNumber('draft')->withoutMiddleware('throttle:60,1')->middleware('throttle:admin-daily-workspace')->name('daily-challenge.workspace.release');
        Route::post('/daily-challenge/workspace/drafts/{draft}/assign', [$workspaceDaily, 'assign'])->whereNumber('draft')->withoutMiddleware('throttle:60,1')->middleware('throttle:admin-daily-workspace')->name('daily-challenge.workspace.assign');
        Route::put('/daily-challenge', [$daily, 'update'])->withoutMiddleware('throttle:60,1')->middleware('throttle:admin-daily-workspace')->name('daily-challenge.update');
        Route::post('/daily-challenge/generate', [$daily, 'generate'])
            ->withoutMiddleware('throttle:60,1')->middleware('throttle:admin-daily-generation')->name('daily-challenge.generate');
        Route::post('/daily-challenge/drafts/{draft}/publish', [$daily, 'publishDraft'])
            ->whereNumber('draft')->withoutMiddleware('throttle:60,1')->middleware('throttle:admin-daily-workspace')->name('daily-challenge.drafts.publish');
        Route::put('/daily-challenge/{scenario}/expires', [$daily, 'expire'])
            ->whereNumber('scenario')->withoutMiddleware('throttle:60,1')->middleware('throttle:admin-daily-workspace')->name('daily-challenge.expires');
        Route::get('/editorial', [$editorial, 'index'])->name('editorial');
        Route::post('/editorial/scenarios', [$editorial, 'generateScenario'])->name('editorial.scenarios');
        Route::post('/editorial/trends', [$editorial, 'generateTrend'])->name('editorial.trends');
        Route::get('/editorial/trend-sources', [$editorial, 'trendSources'])->name('editorial.sources.index');
        Route::post('/editorial/trend-sources', [$editorial, 'verifyTrendSource'])->name('editorial.sources');
        Route::post('/editorial/scenarios/{scenario}/rubrics', [$editorial, 'publishRubric'])
            ->whereNumber('scenario')->name('editorial.rubric');
        Route::get('/editorial/{draft}', [$editorial, 'show'])->whereNumber('draft')->name('editorial.show');
        Route::patch('/editorial/{draft}', [$editorial, 'edit'])->whereNumber('draft')->name('editorial.edit');
        Route::post('/editorial/{draft}/approve', [$editorial, 'approve'])->whereNumber('draft')->name('editorial.approve');
        Route::post('/editorial/{draft}/publish', [$editorial, 'publish'])->whereNumber('draft')->name('editorial.publish');
        Route::get('/refill-packages', [$credits, 'index'])->name('refill-packages');
        Route::get('/packages', [$credits, 'packages'])->name('packages');
        Route::post('/packages', [$credits, 'publishPackage'])->name('packages.publish');
        Route::post('/packages/{package}/disable', [$credits, 'disablePackage'])
            ->whereNumber('package')->name('packages.disable');
        Route::post('/credits/grants', [$credits, 'grant'])->name('credits.grant');
        Route::get('/credits/reconciliation', [$credits, 'reconcile'])->name('credits.reconcile');
        Route::post('/requests/{uuid}/refund-unknown', [$credits, 'resolveUnknown'])
            ->whereUuid('uuid')->name('requests.refund-unknown');
    });

Route::middleware(['auth', 'pm.member', 'verified', 'pm.onboarded'])
    ->prefix('billing')->name('billing.')->group(function (): void {
        $controller = AiCreditCheckoutController::class;
        // Server-calculated membership amounts only; clients cannot submit amounts or payment status.
        Route::post('/membership-checkout',
            [PaymentCheckoutController::class, 'membership'])
            ->middleware('throttle:6,1')->name('membership.checkout');
        Route::post('/membership-term-end', [PaymentCheckoutController::class, 'endAtTerm'])
            ->middleware('throttle:6,1')->name('membership.end-at-term');
        Route::get('/orders/{uuid}',
            [PaymentCheckoutController::class, 'show'])
            ->middleware('throttle:60,1')->whereUuid('uuid')->name('orders.show');
        Route::get('/ai-packages', [$controller, 'packages'])->middleware('throttle:30,1')->name('ai.packages');
        Route::post('/ai-checkout', [$controller, 'checkout'])->middleware('throttle:6,1')->name('ai.checkout');
        Route::post('/ai-refill', [$controller, 'refill'])->middleware('throttle:6,1')->name('ai.refill');
        Route::get('/ai-orders/{uuid}', [$controller, 'order'])->middleware('throttle:60,1')->whereUuid('uuid')->name('ai.orders');
    });

require __DIR__.'/growth-workspace.php';
