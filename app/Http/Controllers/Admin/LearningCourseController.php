<?php

namespace App\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Http\Requests\Admin\SaveLearningCourseRequest;
use App\Models\LearningCourse;
use App\Services\Learning\CourseAuthoring;
use Illuminate\Database\UniqueConstraintViolationException;
use App\Support\Admin\CourseMasterData;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;
use Inertia\Inertia;
use Inertia\Response;
use Throwable;

final class LearningCourseController extends Controller
{
    public function index(Request $request): Response
    {
        $filters = $request->validate([
            'search' => ['nullable', 'string', 'max:120'],
            'status' => ['nullable', 'in:all,published,draft'],
        ]);
        $search = trim($filters['search'] ?? '');
        $status = $filters['status'] ?? 'all';

        $query = LearningCourse::query()->select([
            'id', 'slug', 'title', 'summary', 'category', 'level', 'minutes', 'thumbnail',
            'cover_path', 'access_tier', 'is_published', 'updated_at',
        ]);
        if ($search !== '') {
            $query->where(fn ($builder) => $builder
                ->whereRaw('LOWER(title) LIKE ?', ['%'.mb_strtolower($search).'%'])
                ->orWhereRaw('LOWER(slug) LIKE ?', ['%'.mb_strtolower($search).'%'])
                ->orWhereRaw('LOWER(category) LIKE ?', ['%'.mb_strtolower($search).'%']));
        }
        if ($status !== 'all') {
            $query->where('is_published', $status === 'published');
        }

        $courses = $query->orderByDesc('updated_at')->orderByDesc('id')->paginate(15)->withQueryString();
        $courses->through(fn (LearningCourse $course) => [
            'id' => $course->id,
            ...$course->catalogData(),
            'isPublished' => $course->is_published,
            'updatedAt' => $course->updated_at?->format('M j, Y'),
        ]);
        $stats = LearningCourse::query()->selectRaw(
            'COUNT(*) AS total, SUM(CASE WHEN is_published THEN 1 ELSE 0 END) AS published'
        )->first();

        return Inertia::render('admin/LearningCourses', [
            'courses' => $courses,
            'stats' => ['total' => (int) $stats->total, 'published' => (int) $stats->published],
            'filters' => ['search' => $search, 'status' => $status],
        ]);
    }

    public function create(): Response
    {
        return Inertia::render('admin/LearningCourseEditor', [
            'course' => null,
            'dropdowns' => CourseMasterData::options(),
        ]);
    }

    public function edit(LearningCourse $course): Response
    {
        return Inertia::render('admin/LearningCourseEditor', [
            'dropdowns' => CourseMasterData::options([
                'course_category' => $course->category,
                'course_level' => $course->level,
                'course_access' => $course->access_tier,
            ]),
            'course' => [
                'id' => $course->id,
                ...$course->catalogData(),
                'overview' => $course->overview,
                'presentation' => $course->presentationData(),
                'sortOrder' => $course->sort_order,
                'objectives' => $course->objectives ?? [],
                'outline' => $course->outline ?? [],
                'lessons' => $course->lessons ?? [],
                'isPublished' => $course->is_published,
                'certificateEnabled' => $course->certificate_enabled,
                'practiceEnabled' => $course->practice_enabled,
                'practiceQuestionCount' => $course->practice_question_count,
                'practiceDurationMinutes' => $course->practice_duration_minutes,
            ],
        ]);
    }

    public function store(SaveLearningCourseRequest $request, CourseAuthoring $authoring): RedirectResponse
    {
        [$data, $attachments] = $authoring->prepare($request->safe()->except('cover_image'));
        $slug = Str::slug($data['title']);
        if ($slug === '' || strlen($slug) > 100 || LearningCourse::withTrashed()->where('slug', $slug)->exists()) {
            throw ValidationException::withMessages(['title' => 'Choose a different course title to create a unique link.']);
        }

        $cover = $request->file('cover_image')?->store('learning/course-covers', 'public');
        if ($request->hasFile('cover_image') && ! $cover) {
            throw ValidationException::withMessages(['cover_image' => 'Could not store the course image. Please retry.']);
        }
        try {
            $course = DB::transaction(function () use ($data, $attachments, $slug, $cover, $authoring): LearningCourse {
                $course = LearningCourse::query()->create([...$data, 'slug' => $slug, 'cover_path' => $cover]);
                $authoring->attach($course, $attachments);
                return $course;
            });
        } catch (Throwable $exception) {
            if ($cover) {
                Storage::disk('public')->delete($cover);
            }
            if ($exception instanceof UniqueConstraintViolationException) {
                throw ValidationException::withMessages(['title' => 'A course with this link already exists. Choose a different title.']);
            }
            throw $exception;
        }

        return redirect()->route('admin.learning-courses.content', $course)->with('status', 'Course created. Review your questions and resources here.');
    }

    public function update(SaveLearningCourseRequest $request, LearningCourse $course, CourseAuthoring $authoring): RedirectResponse
    {
        $data = $request->safe()->except('cover_image');
        $cover = $request->file('cover_image')?->store('learning/course-covers', 'public');
        if ($request->hasFile('cover_image') && ! $cover) {
            throw ValidationException::withMessages(['cover_image' => 'Could not store the course image. Please retry.']);
        }
        $previousCover = null;
        try {
            DB::transaction(function () use ($course, $data, $cover, &$previousCover, $authoring): void {
                $locked = LearningCourse::query()->whereKey($course->id)->lockForUpdate()->firstOrFail();
                $previousCover = $locked->cover_path;
                [$data, $attachments] = $authoring->prepare($data, $locked->lessons ?? []);
                $this->ensureContentReferences($locked, $data);
                $locked->update([...$data, ...($cover ? ['cover_path' => $cover] : [])]);
                $authoring->attach($locked, $attachments);
            });
        } catch (Throwable $exception) {
            if ($cover) {
                Storage::disk('public')->delete($cover);
            }
            throw $exception;
        }
        if ($cover && $previousCover) {
            Storage::disk('public')->delete($previousCover);
        }

        return redirect()->route('admin.learning-courses.content', $course)->with('status', 'Course updated successfully.');
    }

    private function ensureContentReferences(LearningCourse $course, array $data): void
    {
        $oldIds = array_filter(array_column($course->lessons ?? [], 'uid'));
        $removedIds = array_diff($oldIds, array_column($data['lessons'], 'uid'));
        if ($removedIds && ($course->resources()->whereIn('lesson_uid', $removedIds)->exists() || $course->questions()->whereIn('lesson_uid', $removedIds)->exists())) {
            throw ValidationException::withMessages(['lessons' => 'Move attached documents and questions before removing this lesson.']);
        }
        $oldOutline = collect($course->outline ?? [])->keyBy('title');
        $newOutline = collect($data['outline'])->keyBy('title');
        foreach ($oldOutline as $title => $section) {
            if (! $newOutline->has($title) && ($course->questions()->where('section_title', $title)->exists() || $course->resources()->where('section_title', $title)->exists())) {
                throw ValidationException::withMessages(['outline' => 'Move questions and resources from the removed or renamed section before saving.']);
            }
            $removedTopics = array_diff($section['topics'] ?? [], $newOutline->get($title)['topics'] ?? []);
            if ($removedTopics && $course->questions()->where('section_title', $title)->whereIn('topic_title', $removedTopics)->exists()) {
                throw ValidationException::withMessages(['outline' => 'Move practice questions to another topic before removing or renaming this topic.']);
            }
        }
        // Explicit lesson documents remain attached when a lecture is moved to another topic.
        $oldLessons = collect($course->lessons ?? [])->keyBy('uid');
        foreach ($data['lessons'] as $lesson) {
            $previous = $oldLessons->get($lesson['uid']);
            if ($previous && count($previous['reading_sections'] ?? []) > count($lesson['reading_sections'] ?? []) && $course->questions()->where('lesson_uid', $lesson['uid'])->where('revisit_section_order', '>', count($lesson['reading_sections'] ?? []))->exists()) {
                throw ValidationException::withMessages(['lessons' => 'Reassign knowledge-check revisit links before removing reading sections.']);
            }
            if ($previous && (($previous['section_title'] ?? null) !== ($lesson['section_title'] ?? null) || ($previous['topic_title'] ?? null) !== ($lesson['topic_title'] ?? null)) && $course->questions()->where('lesson_uid', $lesson['uid'])->exists()) {
                throw ValidationException::withMessages(['lessons' => 'Reassign lesson questions before changing this lesson’s section or topic.']);
            }
            if ($previous && ($previous['section_title'] ?? null) !== ($lesson['section_title'] ?? null)
                && ! empty($lesson['section_title'])) {
                $course->resources()->where('lesson_uid', $lesson['uid'])->update(['section_title' => $lesson['section_title']]);
            }
        }
    }

    public function toggle(LearningCourse $course): RedirectResponse
    {
        $published = DB::transaction(function () use ($course): bool {
            $locked = LearningCourse::query()->whereKey($course->id)->lockForUpdate()->firstOrFail();
            if (! $locked->is_published) {
                $choices = CourseMasterData::values();
                if (! in_array($locked->category, $choices['course_category'], true)) {
                    throw ValidationException::withMessages(['course' => 'Choose an active category in the course editor before publishing.']);
                }
                if (! in_array($locked->access_tier, array_intersect($choices['course_access'], ['free', 'paid', 'pro']), true)) {
                    throw ValidationException::withMessages(['course' => 'Choose an active membership access option in the course editor before publishing.']);
                }
            }
            $locked->update(['is_published' => ! $locked->is_published]);
            return $locked->is_published;
        });

        return back()->with('status', $published ? 'Course published.' : 'Course moved to draft.');
    }

    public function destroy(Request $request, LearningCourse $course): RedirectResponse|JsonResponse
    {
        abort_unless($request->user()?->is_admin, 403);
        $request->validate(['confirmation' => ['required', 'string', 'in:DELETE']]);
        DB::transaction(function () use ($request, $course): void {
            $locked = LearningCourse::query()->whereKey($course->id)->lockForUpdate()->firstOrFail();
            $locked->update(['is_published' => false]);
            $locked->delete();
            DB::table('activity_audit_events')->insert([
                'actor_id' => $request->user()->id, 'member_id' => $request->user()->id,
                'event' => 'course_deleted', 'subject_id' => $locked->id, 'occurred_at' => now(),
            ]);
        });
        $request->session()->forget('course_import_drafts.'.$course->id);
        $request->session()->flash('status', 'Course deleted. Learner records have been retained.');
        return $request->expectsJson() ? response()->json(['deleted' => true]) : redirect()->route('admin.learning-courses.index');
    }
}
