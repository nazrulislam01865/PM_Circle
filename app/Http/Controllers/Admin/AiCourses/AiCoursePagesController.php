<?php

namespace App\Http\Controllers\Admin\AiCourses;

use App\Domain\Learning\AiCourses\AiCourseOptions;
use App\Domain\Learning\AiCourses\AiCoursePresenter;
use App\Domain\Learning\AiCourses\CourseAccess;
use App\Domain\Learning\AiCourses\CourseAnalyticsQuery;
use App\Domain\Learning\AiCourses\CourseGenerationService;
use App\Domain\Learning\AiCourses\CourseStage;
use App\Http\Controllers\Controller;
use App\Models\AiCourseDraft;
use App\Models\AiCourseJob;
use App\Models\AiCourseRelease;
use App\Models\LearningCourse;
use App\Models\User;
use App\Support\Admin\StaffAccess;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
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
        $stages = ['all', 'draft', 'in_review', 'approved', 'published', 'archived'];
        $input = $request->validate(['stage' => ['nullable', Rule::in($stages)], 'status' => ['nullable', Rule::in($stages)],
            'search' => ['nullable', 'string', 'max:120']]);
        $filter = $input['stage'] ?? $input['status'] ?? 'all';
        $search = trim($input['search'] ?? '');
        $like = '%'.mb_strtolower($search).'%';
        $user = $request->user();
        $rawDrafts = AiCourseDraft::withoutGlobalScope('activeAuthoring');
        $draftQuery = (clone $rawDrafts)->leftJoin('learning_courses as linked', 'linked.id', '=', 'ai_course_drafts.learning_course_id')
            ->when($search !== '', fn ($q) => $q->where(fn ($w) => $w
                ->whereRaw('LOWER(ai_course_drafts.title) LIKE ?', [$like])->orWhereRaw('LOWER(ai_course_drafts.topic) LIKE ?', [$like])
                ->orWhereRaw('LOWER(linked.category) LIKE ?', [$like])->orWhereRaw('LOWER(linked.slug) LIKE ?', [$like])))
            ->when($filter === 'archived', fn ($q) => $q->where(fn ($w) => $w->whereNotNull('ai_course_drafts.archived_at')->orWhereNotNull('linked.archived_at')))
            ->when(! in_array($filter, ['all', 'archived'], true), fn ($q) => $q->whereNull('ai_course_drafts.archived_at')->whereNull('linked.archived_at')
                ->whereIn('ai_course_drafts.stage', $filter === 'draft' ? ['draft', 'outline', 'lessons'] : [$filter]))
            ->selectRaw("ai_course_drafts.id as id, 'draft' as kind, ai_course_drafts.title as title");
        $libraryQuery = LearningCourse::query()
            ->whereNotIn('id', (clone $rawDrafts)->whereNotNull('learning_course_id')->select('learning_course_id'))
            ->when($search !== '', fn ($q) => $q->where(fn ($w) => $w->whereRaw('LOWER(title) LIKE ?', [$like])
                ->orWhereRaw('LOWER(category) LIKE ?', [$like])->orWhereRaw('LOWER(slug) LIKE ?', [$like])))
            ->when($filter === 'archived', fn ($q) => $q->whereNotNull('archived_at'))
            ->when(in_array($filter, ['draft', 'published'], true), fn ($q) => $q->whereNull('archived_at')->where('is_published', $filter === 'published'))
            ->when(in_array($filter, ['in_review', 'approved'], true), fn ($q) => $q->whereRaw('1=0'))
            ->selectRaw("id, 'library' as kind, title");
        // Paginate identities before hydrating curriculum, releases and learner rollups.
        $page = DB::query()->fromSub($draftQuery->toBase()->unionAll($libraryQuery->toBase()), 'inventory')
            ->orderBy('kind')->orderBy('title')->orderBy('id')->paginate(15)->withQueryString();
        $ids = $page->getCollection();
        $drafts = (clone $rawDrafts)->whereIntegerInRaw('id', $ids->where('kind', 'draft')->pluck('id'))->get()->sortBy(['title', 'id']);
        $courses = LearningCourse::query()->whereIntegerInRaw('id', $ids->where('kind', 'library')->pluck('id')->merge($drafts->pluck('learning_course_id')->filter()))
            ->get(['id', 'title', 'slug', 'access_tier', 'category', 'cover_path', 'thumbnail', 'level', 'minutes', 'created_by', 'is_published', 'archived_at'])->keyBy('id');
        $rollups = $this->analytics->catalogueRollups($courses);
        $managedIds = AiCourseRelease::query()->whereIntegerInRaw('learning_course_id', $courses->keys())->distinct()->pluck('learning_course_id')->flip();
        $rows = [];
        $details = function (?LearningCourse $course, ?AiCourseDraft $draft = null) use ($user, $rollups, $managedIds): array {
            $courseUrl = $course ? '/admin/learning/courses/'.$course->id : null;
            $archived = (bool) ($draft?->archived_at || $course?->archived_at);
            $managed = $draft !== null || ($course && $managedIds->has($course->id));
            $hasLearners = $course && ($rollups[$course->id]['enrolled'] ?? 0) > 0;
            return [
                'archived' => $archived, 'draftArchived' => (bool) $draft?->archived_at,
                'category' => $course?->category ?: $draft?->topic,
                'cover' => $course?->cover_path ? \Illuminate\Support\Facades\Storage::disk('public')->url($course->cover_path) : null,
                'archive' => ! $archived && ($course || ! $draft?->learning_course_id) && StaffAccess::allows($user, 'courses.publish') ?
                    ($courseUrl ? $courseUrl.'/archive' : '/admin/learning/courses/drafts/'.$draft->id.'/archive') : null,
                'restoreDraft' => $archived && StaffAccess::allows($user, 'courses.publish')
                    ? ($draft?->archived_at ? '/admin/learning/courses/drafts/'.$draft->id.'/restore' : (! $managed && ! $hasLearners ? $courseUrl.'/restore-draft' : null)) : null,
                'delete' => $course && ! $managed && ! $hasLearners && $user->is_admin && StaffAccess::allows($user, 'courses.delete') ? $courseUrl : null,
                'toggle' => $course && ! $managed && (! $course->is_published || ! $hasLearners) && StaffAccess::allows($user, 'courses.publish') ? $courseUrl.'/publish' : null,
                'toggleLabel' => $course?->is_published ? 'Move to draft' : ($archived ? 'Republish' : 'Publish'),
                'reviews' => $course && StaffAccess::allows($user, 'courses.manage') ? $courseUrl.'/reviews' : null,
            ];
        };
        $builtIn = [];
        foreach ($ids->where('kind', 'library') as $entry) {
            if (! ($course = $courses->get($entry->id))) continue;
            $rows['course:'.$course->id] = $details($course);
            $builtIn[] = [
                'id' => $course->id, 'title' => $course->title, 'isPublished' => (bool) $course->is_published,
                'accessTier' => (string) $course->access_tier, 'level' => (string) $course->level, 'minutes' => (int) $course->minutes,
                'rollup' => $rollups[$course->id],
                'learnerHref' => $course->is_published ? route('learning.courses.show', $course->slug, false) : null,
                'analyticsHref' => ($course->is_published || $course->archived_at) ? route('admin.ai-courses.analytics', ['course' => 'course:'.$course->id], false) : null,
                'editHref' => ! $course->archived_at && $this->canEditLibraryCourse($user, $course) ? route('admin.learning-courses.edit', $course->id, false) : null,
            ];
        }
        foreach ($drafts as $draft) $rows['draft:'.$draft->id] = $details($courses->get($draft->learning_course_id), $draft);
        return Inertia::render($request->routeIs('admin.learning-courses.index') ? 'admin/LearningCourses' : 'admin/ai-courses/Index', [
            ...$this->shared($request), 'filter' => $filter, 'search' => $search, 'rowActions' => $rows,
            'listPath' => $request->getPathInfo(), 'pagination' => ['links' => $page->linkCollection(), 'total' => $page->total()],
            'drafts' => $drafts->map(fn ($draft) => $this->present->summary($draft, $rollups[$draft->learning_course_id] ?? null))->values()->all(),
            'builtIn' => $builtIn,
            'archived' => $filter === 'archived' ? AiCourseRelease::query()->whereNotNull('archived_at')
                ->when($search !== '', fn ($q) => $q->whereRaw('LOWER(title) LIKE ?', [$like]))
                ->orderByDesc('id')->get()->map(fn (AiCourseRelease $release): array => $this->present->release($release))->all() : [],
            'draftCount' => AiCourseDraft::query()->count(), 'settings' => $this->present->settings(),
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
