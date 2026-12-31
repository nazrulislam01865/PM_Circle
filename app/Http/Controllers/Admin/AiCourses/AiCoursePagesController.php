<?php

namespace App\Http\Controllers\Admin\AiCourses;

use Illuminate\Support\Facades\DB;
use App\Domain\Learning\AiCourses\AiCourseOptions;
use App\Domain\Learning\AiCourses\AiCoursePresenter;
use App\Domain\Learning\AiCourses\CourseAccess;
use App\Domain\Learning\AiCourses\CourseAnalyticsQuery;
use App\Domain\Learning\AiCourses\CourseGenerationService;
use App\Domain\Learning\AiCourses\CourseStage;
use App\Http\Controllers\Controller;
use App\Domain\Learning\Versions\CourseVersions;
use App\Models\AiCourseDraft;
use App\Models\AiCourseJob;
use App\Models\AiCourseRelease;
use App\Models\LearningCourse;
use App\Models\LearningCourseEdit;
use App\Models\User;
use App\Support\Admin\StaffAccess;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Route;
use Illuminate\Validation\Rule;
use Inertia\Inertia;
use Inertia\Response;

final class AiCoursePagesController extends Controller
{
    public function __construct(private readonly AiCoursePresenter $present, private readonly CourseAnalyticsQuery $analytics) {}

    /** @return array<string, mixed> */
    private function shared(Request $request, ?AiCourseDraft $draft = null): array
    {
        return [
            'permissions' => CourseAccess::permissions($request->user(), $draft),
            'flash' => ['status' => $request->session()->get('status'), 'warning' => $request->session()->get('warning')],
        ];
    }

    public function overview(Request $request): Response
    {
        $drafts = AiCourseDraft::query()->orderByDesc('updated_at')->orderByDesc('id')->get();
        $last = $drafts->first(fn (AiCourseDraft $draft): bool => ! in_array($draft->stage, ['published', 'approved'], true));
        $issues = $drafts->filter(function (AiCourseDraft $draft): bool {
            $status = AiCourseJob::query()->where('draft_id', $draft->id)->orderByDesc('id')->value('status');

            return $status !== null && ! in_array($status, ['completed', 'queued', 'running'], true);
        });
        $user = $request->user();
        $link = fn (string $name, string $permission, array $parameters = []): ?string => Route::has($name) && StaffAccess::allows($user, $permission) ? route($name, $parameters, false) : null;

        return Inertia::render('admin/ai-courses/Overview', [
            ...$this->shared($request),
            'lastDraft' => $last ? $this->present->summary($last) : null,
            'inReview' => $drafts->where('stage', 'in_review')->count(),
            'approved' => $drafts->where('stage', 'approved')->count(),
            'issueCount' => $issues->count(),
            'latestIssueDraftId' => $issues->first()?->id,
            'links' => [
                'analytics' => route('admin.ai-courses.analytics', [], false),
                'challengeActivity' => $link('admin.ai.daily-challenge.workspace', 'daily.view'),
                'newsActivity' => $link('admin.newsletter.setup', 'newsletter.view'),
                'aiUsage' => $link('admin.ai.workspace.section', 'ai_workspace.view', ['section' => 'usage']),
                'testLab' => null,
            ],
        ]);
    }

    public function index(Request $request): Response
    {
        $filter = $request->validate(['stage' => ['nullable', Rule::in(['all', 'draft', 'in_review', 'approved', 'published', 'archived'])]])['stage'] ?? 'all';
        $drafts = AiCourseDraft::query()->orderByDesc('updated_at')->orderByDesc('id')->get()
            ->filter(fn (AiCourseDraft $draft): bool => match ($filter) {
                'all' => true,
                'draft' => in_array($draft->stage, ['draft', 'outline', 'lessons'], true),
                default => $draft->stage === $filter,
            });
        // Every Course library course that is not an AI course (those already appear as AI rows above).
        $user = $request->user();
        $enrolled = DB::table('learning_demo_course_enrollments')->selectRaw('course_slug, COUNT(*) AS total')->groupBy('course_slug')->pluck('total', 'course_slug');
        $edited = CourseVersions::available() ? LearningCourseEdit::query()->pluck('course_id')->flip() : collect();
        $builtIn = in_array($filter, ['all', 'draft', 'published'], true)
            ? LearningCourse::query()->whereNotIn('id', CourseAnalyticsQuery::moduleCourseIds())
                ->when($filter !== 'all', fn ($query) => $query->where('is_published', $filter === 'published'))
                ->orderByDesc('is_published')->orderBy('title')->get()
                ->map(fn (LearningCourse $course): array => [
                    'id' => $course->id, 'title' => $course->title,
                    'isPublished' => (bool) $course->is_published,
                    'accessTier' => (string) $course->access_tier,
                    'level' => (string) $course->level, 'minutes' => (int) $course->minutes,
                    'rollup' => $this->analytics->rollup($course),
                    'enrolledCount' => (int) ($enrolled[$course->slug] ?? 0),
                    'learnerHref' => $course->is_published ? route('learning.courses.show', $course->slug, false) : null,
                    'analyticsHref' => $course->is_published ? route('admin.ai-courses.analytics', ['course' => 'course:'.$course->id], false) : null,
                    'historyHref' => route('admin.learning-courses.history', $course->id, false),
                    'hasUnpublishedChanges' => $edited->has($course->id),
                    'editHref' => $this->canEditLibraryCourse($user, $course) ? route('admin.learning-courses.edit', $course->id, false) : null,
                ])->values()->all()
            : [];

        return Inertia::render('admin/ai-courses/Index', [
            ...$this->shared($request),
            'filter' => $filter,
            'drafts' => $drafts->map(fn (AiCourseDraft $draft): array => $this->present->summary($draft))->values()->all(),
            'builtIn' => $builtIn,
            'archived' => $filter === 'archived' ? AiCourseRelease::query()->whereNotNull('archived_at')->orderByDesc('id')->get()->map(fn (AiCourseRelease $release): array => $this->present->release($release))->all() : [],
            'draftCount' => AiCourseDraft::query()->count(),
            'settings' => $this->present->settings(),
        ]);
    }

    public function create(Request $request): Response
    {
        return Inertia::render('admin/ai-courses/Create', [
            ...$this->shared($request),
            'settings' => $this->present->settings(),
            'draftCount' => AiCourseDraft::query()->count(),
            'options' => AiCourseOptions::forms(),
        ]);
    }

    public function review(Request $request): Response
    {
        return Inertia::render('admin/ai-courses/ReviewQueue', [
            ...$this->shared($request),
            'drafts' => AiCourseDraft::query()->whereIn('stage', ['in_review', 'approved'])->orderByDesc('updated_at')->orderByDesc('id')->get()
                ->map(fn (AiCourseDraft $draft): array => $this->present->summary($draft))->values()->all(),
        ]);
    }

    public function releases(Request $request): Response
    {
        return Inertia::render('admin/ai-courses/Releases', [
            ...$this->shared($request),
            'releases' => AiCourseRelease::query()->orderByDesc('id')->get()->map(fn (AiCourseRelease $release): array => $this->present->release($release))->all(),
            'max' => AiCourseOptions::MAX_RELEASES,
        ]);
    }

    public function analytics(Request $request): Response
    {
        $courses = $this->analytics->options();
        $values = array_column($courses, 'value');
        $input = $request->validate([
            'course' => ['nullable', 'string', 'max:40'],
            'period' => ['nullable', Rule::in(['7', '30', 'all'])],
            'source' => ['nullable', Rule::in(['platform'])],
            'scope' => ['nullable', Rule::in(['version', 'family'])],
            'tab' => ['nullable', Rule::in(['performance', 'learners', 'feedback'])],
        ]);
        $permissions = CourseAccess::permissions($request->user());
        $tab = $input['tab'] ?? 'performance';
        if ($tab === 'learners' && ! $permissions['isAdminView']) {
            $tab = 'performance';
        }
        $filters = [
            'course' => in_array($input['course'] ?? null, $values, true) ? $input['course'] : ($values[0] ?? ''),
            'period' => $input['period'] ?? '30', 'source' => 'platform', 'scope' => $input['scope'] ?? 'version', 'tab' => $tab,
        ];
        $report = $this->analytics->report($filters, $permissions['isAdminView']);

        return Inertia::render('admin/ai-courses/Analytics', [
            ...$this->shared($request),
            'filters' => $filters,
            'courses' => $courses,
            'sources' => [['value' => 'platform', 'label' => 'Platform records']],
            ...$report,
        ]);
    }

    public function guide(Request $request): Response
    {
        return Inertia::render('admin/ai-courses/Guide', $this->shared($request));
    }

    public function workspace(Request $request, AiCourseDraft $draft, ?int $step = null): Response|RedirectResponse
    {
        abort_if($step !== null && ($step < 1 || $step > 5), 404);
        $lessons = $draft->lessons()->get();
        $progress = CourseStage::progress($draft, $lessons);
        if ($step !== null && $step > $progress['maxStep']) {
            return redirect()->route('admin.ai-courses.workspace', ['draft' => $draft->id, 'step' => $progress['maxStep']])
                ->with('warning', $progress['reason']);
        }

        return Inertia::render('admin/ai-courses/Workspace', [
            ...$this->shared($request, $draft),
            'draft' => function () use ($draft, $lessons, $progress): array {
                // A job whose queue worker stopped would otherwise show Running forever.
                CourseGenerationService::expireStale($draft);

                return [...$this->present->draft($draft, $lessons), 'progress' => $progress];
            },
            'step' => $step ?? $progress['maxStep'],
            'settings' => $this->present->settings(),
            'connection' => $this->present->connection(),
            'releases' => $draft->releases()->orderByDesc('revision')->get()->map(fn (AiCourseRelease $release): array => $this->present->release($release))->all(),
            'options' => AiCourseOptions::forms(),
        ]);
    }

    /** Mirrors EnsureAdminPermission for admin.learning-courses.edit. */
    private function canEditLibraryCourse(?User $user, LearningCourse $course): bool
    {
        $owner = $course->created_by !== null && (int) $course->created_by === (int) $user?->id;
        if (! StaffAccess::allows($user, 'courses.edit_all') && ! (StaffAccess::allows($user, 'courses.edit_own') && $owner)) {
            return false;
        }

        return ! $course->is_published || StaffAccess::allows($user, 'courses.publish');
    }
}
