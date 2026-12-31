<?php

namespace App\Http\Controllers\Admin;

use App\Domain\Learning\AiCourses\CourseAccess;
use App\Domain\Learning\AiCourses\CourseDraftRestore;
use App\Domain\Learning\Versions\CourseEdits;
use App\Domain\Learning\Versions\CourseRewriteCheck;
use App\Domain\Learning\Versions\CourseUpdatePresenter;
use App\Domain\Learning\Versions\CourseVersions;
use App\Http\Controllers\Controller;
use App\Models\AiCourseDraft;
use App\Models\LearningCourse;
use App\Models\LearningCourseVersion;
use App\Models\User;
use App\Services\Learning\CourseSlugAllocator;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;
use Inertia\Inertia;
use Inertia\Response;

/** Review and publish an update of a Course library course, and the history of every course. */
final class LearningCourseUpdateController extends Controller
{
    public function review(Request $request, LearningCourse $course): Response
    {
        $edit = CourseEdits::pending($course);
        $candidate = $edit ? CourseEdits::candidate($course, $edit) : null;

        return Inertia::render('admin/learning/CourseUpdate', [
            'course' => $this->course($course),
            'revision' => $edit ? CourseEdits::revision($course, $edit) : null,
            // Another update went live after these changes were started.
            'outdated' => $edit !== null && $edit->base_version !== CourseVersions::number($course),
            'update' => $candidate === null ? null : CourseUpdatePresenter::plan($course, CourseVersions::state($course), $candidate, $request->user()),
        ]);
    }

    public function publish(Request $request, LearningCourse $course, CourseEdits $edits, CourseRewriteCheck $check): RedirectResponse
    {
        $data = $request->validate(['revision' => ['required', 'string', 'size:64'], ...CourseUpdatePresenter::rules()]);
        $edit = CourseEdits::pending($course) ?? throw ValidationException::withMessages(['publish' => 'There are no unpublished changes.']);
        if (! hash_equals(CourseEdits::revision($course, $edit), $data['revision'])) {
            throw ValidationException::withMessages(['publish' => 'The course changed while you were looking at this page. Check the list again, then publish.']);
        }
        CourseUpdatePresenter::enforce($check, $course, CourseEdits::candidate($course, $edit), $request->user(), $data['override_reason'] ?? null);
        $version = $edits->publish($course, $request->user(), $data['revision'], ['note' => $data['note'] ?? null, 'notify' => (bool) ($data['notify'] ?? false), 'override' => $data['override_reason'] ?? null]);

        return redirect()->route('admin.learning-courses.history', $course->id)->with('status', "Version {$version->version} is live.".($version->notified ? ' Learners are being notified.' : ''));
    }

    public function discard(Request $request, LearningCourse $course): RedirectResponse
    {
        CourseEdits::discard($course, $request->user());

        return redirect()->route('admin.learning-courses.edit', $course->id)->with('status', 'Changes discarded. The editor shows what learners see.');
    }

    public function copy(Request $request, LearningCourse $course, CourseEdits $edits, CourseSlugAllocator $slugs): RedirectResponse
    {
        $copy = $edits->copyAsNew($course, $request->user(), $slugs);

        return redirect()->route('admin.learning-courses.edit', $copy->id)->with('status', 'Saved as a new course. It is not published yet. The original course is unchanged.');
    }

    public function history(Request $request, LearningCourse $course): Response
    {
        if (CourseVersions::tracked($course) && CourseVersions::latest($course) === null) {
            // A course from before this history gets its first entries the first time someone looks.
            DB::transaction(fn () => app(CourseVersions::class)->sync(LearningCourse::query()->whereKey($course->id)->lockForUpdate()->firstOrFail()), 3);
        }
        $draft = $this->draft($course);
        $versions = CourseVersions::available() ? LearningCourseVersion::query()->where('course_id', $course->id)->orderByDesc('version')
            ->get(['id', 'version', 'source', 'release_id', 'title', 'lesson_count', 'changes', 'note', 'notified', 'override_reason', 'published_by', 'published_at']) : collect();
        $names = User::query()->whereIn('id', $versions->pluck('published_by')->filter())->pluck('name', 'id');
        $open = $request->validate(['version' => ['nullable', 'integer', 'min:1']])['version'] ?? null;
        $shown = $open !== null ? LearningCourseVersion::query()->where('course_id', $course->id)->where('version', $open)->firstOrFail() : null;

        return Inertia::render('admin/learning/CourseHistory', [
            'course' => $this->course($course),
            'editable' => $this->mayEdit($request->user(), $course),
            'hasUnpublishedChanges' => CourseEdits::pending($course) !== null || ($draft !== null && $draft->stage !== 'published'),
            'versions' => $versions->map(fn (LearningCourseVersion $version, int $index): array => [
                'version' => $version->version, 'live' => $index === 0, 'title' => $version->title, 'lessonCount' => $version->lesson_count, 'note' => $version->note,
                'notified' => $version->notified, 'overrideReason' => $version->override_reason, 'publishedBy' => $names->get($version->published_by),
                'publishedAt' => $version->published_at->toIso8601String(), 'source' => $version->source,
                'counts' => $version->changes['counts'] ?? null, 'fields' => $version->changes['fields'] ?? [],
                'lessons' => array_map(fn (array $lesson): array => ['title' => $lesson['title'], 'kind' => $lesson['kind'], 'moved' => $lesson['moved']], $version->changes['lessons'] ?? []),
            ])->values()->all(),
            'open' => $shown === null ? null : CourseUpdatePresenter::version($course, $shown),
        ]);
    }

    /** An earlier version becomes unpublished changes in the place it was written: the AI workspace or the course editor. */
    public function restore(Request $request, LearningCourse $course, int $version, CourseEdits $edits, CourseDraftRestore $drafts): RedirectResponse
    {
        $version = LearningCourseVersion::query()->where('course_id', $course->id)->where('version', $version)->firstOrFail();
        abort_unless($this->mayEdit($request->user(), $course), 403);
        $draft = $version->release_id ? $this->draft($course) : null;
        if ($draft !== null && ($release = $draft->releases()->find($version->release_id))) {
            $drafts->restore($draft, $release, $request->user());

            return redirect()->route('admin.ai-courses.workspace', ['draft' => $draft->id, 'step' => 4])
                ->with('status', "Version {$version->version} is back as unpublished changes. Check it, then publish it.");
        }
        $edits->restore($course, $version, $request->user());

        return redirect()->route('admin.learning-courses.update-review', $course->id)->with('status', "Version {$version->version} is back as unpublished changes. Check it, then publish it.");
    }

    private function draft(LearningCourse $course): ?AiCourseDraft
    {
        return AiCourseDraft::query()->where('learning_course_id', $course->id)->latest('id')->first();
    }

    private function mayEdit(?User $user, LearningCourse $course): bool
    {
        return CourseAccess::canEdit($user) || CourseAccess::canEdit($user, $this->draft($course) ?? (new AiCourseDraft)->forceFill(['created_by' => $course->created_by]));
    }

    /** @return array<string, mixed> */
    private function course(LearningCourse $course): array
    {
        $draft = $this->draft($course);

        return ['id' => $course->id, 'title' => $course->title, 'version' => CourseVersions::number($course), 'live' => (bool) $course->is_published, 'learners' => CourseVersions::learners($course),
            'editHref' => route('admin.learning-courses.edit', $course->id, false),
            'workspaceHref' => $draft ? route('admin.ai-courses.workspace', ['draft' => $draft->id, 'step' => 4], false) : null,
            'reviewHref' => route('admin.learning-courses.update-review', $course->id, false),
            'historyHref' => route('admin.learning-courses.history', $course->id, false),
            'learnerHref' => $course->is_published ? route('learning.courses.show', $course->slug, false) : null];
    }
}
