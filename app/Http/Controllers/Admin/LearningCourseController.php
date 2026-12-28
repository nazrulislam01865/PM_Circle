<?php

namespace App\Http\Controllers\Admin;

use App\Domain\Learning\AiCourses\CourseCoverAsset;
use App\Http\Controllers\Controller;
use App\Http\Requests\Admin\SaveLearningCourseRequest;
use App\Models\LearningCourse;
use App\Models\LearningCourseQuestion;
use App\Models\LearningCourseResource;
use App\Services\Learning\CourseAuthoring;
use App\Services\Learning\CourseEditorDraftMedia;
use App\Services\Learning\CourseSlugAllocator;
use Illuminate\Database\UniqueConstraintViolationException;
use App\Support\Admin\CourseMasterData;
use App\Support\Admin\StaffAccess;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;
use Illuminate\Validation\Rule;
use Inertia\Inertia;
use Inertia\Response;
use Throwable;

final class LearningCourseController extends Controller
{
    public function create(): Response
    {
        return Inertia::render('admin/LearningCourseEditor', [
            'course' => null,
            'dropdowns' => CourseMasterData::options(),
        ]);
    }

    public function edit(Request $request, LearningCourse $course): Response
    {
        return Inertia::render('admin/LearningCourseEditor', [
            'lessonContent' => fn () => ($request->has('tab') || $request->query('editor_section') === 'course-resources') ? $this->editorContentData($request, $course) : null,
            'editorSection' => $request->query('editor_section'),
            'dropdowns' => fn () => CourseMasterData::options([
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

    private function editorContentData(Request $request, LearningCourse $course): array
    {
        $filters = $request->validate([
            'search' => ['nullable', 'string', 'max:120'],
            'section' => ['nullable', 'string', 'max:200'],
            'type' => ['nullable', Rule::in(['all', 'question', 'scenario'])],
            'lesson' => ['nullable', 'uuid'],
            'tab' => ['nullable', Rule::in(['questions', 'resources', 'references'])],
        ]);
        $search = trim($filters['search'] ?? '');
        $section = $filters['section'] ?? '';
        $type = $filters['type'] ?? 'all';
        $query = LearningCourseQuestion::query()->where('course_id', $course->id);
        if ($search !== '') {
            $query->where(fn ($q) => $q->whereRaw('LOWER(code) LIKE ?', ['%'.mb_strtolower($search).'%'])
                ->orWhereRaw('LOWER(prompt) LIKE ?', ['%'.mb_strtolower($search).'%']));
        }
        if ($section !== '') {
            $query->where('section_title', $section);
        }
        if ($type !== 'all') {
            $query->where('kind', $type);
        }
        $lessonFilter = $filters['lesson'] ?? null;
        if ($lessonFilter && ! collect($course->lessons ?? [])->contains('uid', $lessonFilter)) {
            abort(404);
        }
        $query->when($lessonFilter, fn ($q) => $q->where('lesson_uid', $lessonFilter));
        $tab = $filters['tab'] ?? ($request->query('editor_section') === 'course-resources' ? 'resources' : 'questions');
        $empty = ['data' => [], 'links' => [], 'total' => 0, 'from' => null, 'to' => null];
        $questions = $tab === 'questions' ? $query->orderBy('id', $lessonFilter ? 'asc' : 'desc')->paginate(15, [
            'id', 'code', 'section_title', 'topic_title', 'kind', 'difficulty', 'question_type', 'prompt',
            'options', 'correct_option', 'explanation', 'incorrect_feedback', 'option_explanations', 'revisit_section_order', 'is_published', 'lesson_uid', 'scenario_text', 'scenario_video_url',
        ], 'page')->withQueryString() : $empty;
        $resources = in_array($tab, ['resources', 'references'], true) ? LearningCourseResource::query()->where('course_id', $course->id)
            ->when($tab === 'references', fn ($query) => $query->where('kind', 'reference'), fn ($query) => $query->whereIn('kind', ['file', 'link']))
            ->when($lessonFilter, fn ($query) => $query->where('lesson_uid', $lessonFilter))
            ->orderBy('id', $lessonFilter ? 'asc' : 'desc')->paginate(15, [
                'id', 'title', 'section_title', 'lesson_uid', 'description', 'kind', 'url',
                'original_name', 'is_published',
            ], 'resources_page')->withQueryString() : $empty;
        return [
            'questions' => $questions,
            'resources' => $resources,
            'filters' => ['search' => $search, 'section' => $section, 'type' => $type],
            'initialTab' => $tab,
            'initialLesson' => $lessonFilter,
        ];
    }

    public function store(SaveLearningCourseRequest $request, CourseAuthoring $authoring, CourseSlugAllocator $slugs, \App\Services\Learning\LessonImages $images, CourseEditorDraftMedia $draftMedia): RedirectResponse
    {
        [$data, $attachments] = $authoring->prepare($request->safe()->except(['cover_image', 'lesson_images', 'lesson_image_indices']));
        $slug = Str::slug($data['title']);
        if ($slug === '' || strlen($slug) > 100) {
            throw ValidationException::withMessages(['title' => 'Choose a title that produces a valid course link.']);
        }
        $slug = $slugs->available([$slug])[$slug];
        if ($slug === null) {
            throw ValidationException::withMessages(['title' => 'A published or draft course with this link already exists. Edit or delete the existing course first.']);
        }

        $cover = $request->file('cover_image')?->store('learning/course-covers', 'public');
        if ($request->hasFile('cover_image') && ! $cover) {
            throw ValidationException::withMessages(['cover_image' => 'Could not store the course image. Please retry.']);
        }
        try {
            $course = DB::transaction(function () use ($data, $attachments, $slug, $cover, $authoring, $images, $request, $draftMedia): LearningCourse {
                $data = $images->apply($data, $request->file('lesson_images', []));
                $course = LearningCourse::query()->create([...$data, 'slug' => $slug, 'cover_path' => $cover, 'created_by' => $request->user()->id]);
                $promoted = $draftMedia->promote($data, (int) $request->user()->id, $course->id);
                if ($promoted !== $data) $course->update($promoted);
                $authoring->attach($course, $attachments);
                return $course;
            });
        } catch (Throwable $exception) {
            $images->discard();
            $draftMedia->discard();
            if ($cover) {
                Storage::disk('public')->delete($cover);
            }
            if ($exception instanceof UniqueConstraintViolationException) {
                throw ValidationException::withMessages(['title' => 'A course with this link already exists. Choose a different title.']);
            }
            throw $exception;
        }

        $draftMedia->commit();
        if (! StaffAccess::allows($request->user(), 'courses.edit_all') && ! StaffAccess::allows($request->user(), 'courses.edit_own')) {
            return redirect()->route('admin.learning-courses.index')->with('status', 'Course created.');
        }
        return redirect()->route('admin.learning-courses.edit', $this->editorDestination($request, $course, 'course-lessons', $course->lessons ?? []))->with('status', 'Course created. You can now manage lesson questions and resources.');
    }

    public function update(SaveLearningCourseRequest $request, LearningCourse $course, CourseAuthoring $authoring, \App\Services\Learning\LessonImages $images): RedirectResponse
    {
        $data = $request->safe()->except(['cover_image', 'lesson_images', 'lesson_image_indices']);
        $cover = $request->file('cover_image')?->store('learning/course-covers', 'public');
        if ($request->hasFile('cover_image') && ! $cover) {
            throw ValidationException::withMessages(['cover_image' => 'Could not store the course image. Please retry.']);
        }
        $previousCover = null;
        try {
            $savedLessons = DB::transaction(function () use ($course, $data, $cover, &$previousCover, $authoring, $images, $request): array {
                $locked = LearningCourse::query()->whereKey($course->id)->lockForUpdate()->firstOrFail();
                if ($locked->archived_at !== null || ($locked->is_published !== (bool) ($data['is_published'] ?? false) && $locked->isAiManaged())) {
                    throw ValidationException::withMessages(['course' => 'Use the catalogue to republish an archived manual course, or the AI workspace to publish a reviewed version.']);
                }
                if ($locked->is_published && ! ($data['is_published'] ?? false) && $locked->hasEnrollments()) {
                    throw ValidationException::withMessages(['course' => 'Archive this course instead so enrolled learners keep access.']);
                }
                $previousCover = $locked->cover_path;
                [$data, $attachments] = $authoring->prepare($data, $locked->lessons ?? []);
                $this->ensureContentReferences($locked, $data);
                $data = $images->apply($data, $request->file('lesson_images', []), $locked->lessons ?? []);
                $locked->update([...$data, ...($cover ? ['cover_path' => $cover] : [])]);
                $authoring->attach($locked, $attachments);
                return $locked->lessons ?? [];
            });
        } catch (Throwable $exception) {
            $images->discard();
            if ($cover) {
                Storage::disk('public')->delete($cover);
            }
            throw $exception;
        }
        if ($cover && $previousCover && ! str_starts_with($previousCover, CourseCoverAsset::RELEASE_DIRECTORY)) {
            Storage::disk('public')->delete($previousCover);
        }

        return redirect()->route('admin.learning-courses.edit', $this->editorDestination($request, $course, 'course-info', $savedLessons))->with('status', 'Course updated successfully.');
    }

    /** Keep the active editor section; never accept a client-supplied redirect URL. */
    private function editorDestination(Request $request, LearningCourse $course, string $fallback, array $lessons = []): array
    {
        $section = $request->query('editor_section');
        $section = in_array($section, ['course-info', 'course-objectives', 'course-outline', 'course-lessons', 'course-resources', 'course-provider', 'course-faq', 'course-practice_examples', 'course-practice-settings', 'course-publication'], true) ? $section : $fallback;
        $destination = ['course' => $course, 'editor_section' => $section];
        $tab = $request->query('tab');
        $lesson = $request->query('lesson');
        if ($section === 'course-lessons' && in_array($tab, ['questions', 'resources', 'references'], true)) {
            $position = $request->query('lesson_position');
            if ($lesson === null && $position !== null) {
                if (! is_string($position) || ! ctype_digit($position) || ! isset($lessons[(int) $position]['uid'])) {
                    return $destination;
                }
                $lesson = $lessons[(int) $position]['uid'];
            }
            if ($lesson === null) {
                $destination['tab'] = $tab;
            } elseif (is_string($lesson) && Str::isUuid($lesson) && collect($lessons)->contains('uid', $lesson)) {
                $destination['tab'] = $tab;
                $destination['lesson'] = $lesson;
            }
        }
        return $destination;
    }

    private function ensureContentReferences(LearningCourse $course, array $data): void
    {
        $oldIds = array_filter(array_column($course->lessons ?? [], 'uid'));
        $removedIds = array_diff($oldIds, array_column($data['lessons'], 'uid'));
        if ($removedIds && ($course->resources()->whereIn('lesson_uid', $removedIds)->exists() || $course->questions()->whereIn('lesson_uid', $removedIds)->exists())) {
            throw ValidationException::withMessages(['lessons' => 'Move attached documents and questions before removing this lesson.']);
        }
        $moduleMode = collect($data['outline'])->every(fn ($module) => ! empty($module['module_id']));
        $oldOutline = collect($course->outline ?? [])->keyBy('title');
        $newOutline = collect($data['outline'])->keyBy('title');
        foreach ($oldOutline as $title => $section) {
            if (! $newOutline->has($title) && ($course->questions()->where('section_title', $title)->when($moduleMode, fn ($query) => $query->whereNull('lesson_uid'))->exists() || $course->resources()->where('section_title', $title)->when($moduleMode, fn ($query) => $query->whereNull('lesson_uid'))->exists())) {
                throw ValidationException::withMessages(['outline' => 'Move questions and resources from the removed or renamed section before saving.']);
            }
            $removedTopics = array_diff($section['topics'] ?? [], $newOutline->get($title)['topics'] ?? []);
            if ($removedTopics && $course->questions()->where('section_title', $title)->whereIn('topic_title', $removedTopics)->when($moduleMode, fn ($query) => $query->whereNull('lesson_uid'))->exists()) {
                throw ValidationException::withMessages(['outline' => 'Move practice questions to another topic before removing or renaming this topic.']);
            }
        }
        // Explicit lesson documents remain attached when a lecture is moved to another topic.
        $oldLessons = collect($course->lessons ?? [])->keyBy('uid');
        foreach ($data['lessons'] as $lesson) {
            $previous = $oldLessons->get($lesson['uid']);
            if ($previous && (($previous['section_title'] ?? null) !== ($lesson['section_title'] ?? null) || ($previous['topic_title'] ?? null) !== ($lesson['topic_title'] ?? null))) {
                if ($moduleMode) {
                    // The lesson UUID is the attachment identity. Only update its legacy display labels.
                    $course->questions()->where('lesson_uid', $lesson['uid'])->update([
                        'section_title' => $lesson['section_title'], 'topic_title' => $lesson['topic_title'],
                    ]);
                } elseif ($course->questions()->where('lesson_uid', $lesson['uid'])->exists()) {
                    throw ValidationException::withMessages(['lessons' => 'Reassign lesson questions before changing this lesson’s section or topic.']);
                }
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
            if ($locked->isAiManaged()) {
                throw ValidationException::withMessages(['course' => 'Use the AI workspace to publish a reviewed version.']);
            }
            if ($locked->is_published && $locked->hasEnrollments()) {
                throw ValidationException::withMessages(['course' => 'Archive this course instead so enrolled learners keep access.']);
            }
            if (! $locked->is_published) {
                $choices = CourseMasterData::values();
                if (! in_array($locked->category, $choices['course_category'], true)) {
                    throw ValidationException::withMessages(['course' => 'Choose an active category in the course editor before publishing.']);
                }
                if (! in_array($locked->access_tier, array_intersect($choices['course_access'], ['free', 'paid', 'pro']), true)) {
                    throw ValidationException::withMessages(['course' => 'Choose an active membership access option in the course editor before publishing.']);
                }
            }
            $locked->update(['is_published' => ! $locked->is_published, 'archived_at' => null]);
            return $locked->is_published;
        });

        return back()->with('status', $published ? 'Course published.' : 'Course moved to draft.');
    }

    public function archive(Request $request, LearningCourse $course): RedirectResponse
    {
        DB::transaction(function () use ($request, $course): void {
            $row = LearningCourse::query()->whereKey($course->id)->lockForUpdate()->firstOrFail();
            if ($row->archived_at) return;
            $at = now();
            $row->update(['archived_at' => $at, 'is_published' => false]);
            \App\Models\AiCourseRelease::query()->where('learning_course_id', $row->id)->whereNull('archived_at')
                ->update(['archived_at' => $at, 'archived_by' => $request->user()->id, 'updated_at' => $at]);
            DB::table('activity_audit_events')->insert(['actor_id' => $request->user()->id, 'member_id' => $request->user()->id,
                'event' => 'course_archived', 'subject_id' => $row->id, 'occurred_at' => $at]);
        }, 3);
        return back()->with('status', 'Course archived. Existing learners keep their access.');
    }

    public function restoreManualDraft(Request $request, LearningCourse $course): RedirectResponse
    {
        DB::transaction(function () use ($request, $course): void {
            $row = LearningCourse::query()->whereKey($course->id)->lockForUpdate()->firstOrFail();
            abort_unless($row->archived_at, 404);
            if ($row->isAiManaged() || $row->hasEnrollments()) {
                throw ValidationException::withMessages(['course' => 'Restore published learner access via republish, not as an unpublished draft.']);
            }
            $row->update(['archived_at' => null, 'is_published' => false]);
            DB::table('activity_audit_events')->insert(['actor_id' => $request->user()->id, 'member_id' => $request->user()->id,
                'event' => 'course_draft_restored', 'subject_id' => $row->id, 'occurred_at' => now()]);
        }, 3);
        return back()->with('status', 'Course restored as an unpublished draft.');
    }

    public function archiveDraft(Request $request, \App\Models\AiCourseDraft $draft): RedirectResponse
    {
        DB::transaction(function () use ($request, $draft): void {
            $row = \App\Models\AiCourseDraft::query()->whereKey($draft->id)->lockForUpdate()->firstOrFail();
            if ($row->learning_course_id || $row->jobs()->whereIn('status', ['queued', 'running'])->exists() ||
                in_array(\App\Domain\Learning\AiCourses\CourseCoverWorkflow::state($row), ['queued', 'running', 'processing', 'unknown'], true)) {
                throw ValidationException::withMessages(['course' => 'This draft has an active job or a published course. Refresh the catalogue before archiving.']);
            }
            $row->forceFill(['archived_at' => now()])->save();
            DB::table('activity_audit_events')->insert(['actor_id' => $request->user()->id, 'member_id' => $request->user()->id,
                'event' => 'course_draft_archived', 'subject_id' => $row->id, 'occurred_at' => now()]);
        }, 3);
        return back()->with('status', 'Course draft archived.');
    }

    public function restoreDraft(Request $request, int $draft): RedirectResponse
    {
        DB::transaction(function () use ($draft): void {
            $settings = \App\Models\AiCourseSettings::current();
            \App\Models\AiCourseSettings::whereKey($settings->id)->lockForUpdate()->firstOrFail();
            $row = \App\Models\AiCourseDraft::withoutGlobalScope('activeAuthoring')->whereKey($draft)->whereNotNull('archived_at')->lockForUpdate()->firstOrFail();
            if (\App\Models\AiCourseDraft::query()->count() >= \App\Domain\Learning\AiCourses\AiCourseOptions::MAX_DRAFTS) {
                throw ValidationException::withMessages(['course' => 'Archive another draft before restoring this one.']);
            }
            $row->forceFill(['archived_at' => null])->save();
        }, 3);
        return back()->with('status', 'Course draft restored.');
    }

    public function destroy(Request $request, LearningCourse $course): RedirectResponse|JsonResponse
    {
        abort_unless($request->user()?->is_admin, 403);
        $request->validate(['confirmation' => ['required', 'string', 'regex:/\A\s*DELETE\s*\z/i']]);
        DB::transaction(function () use ($request, $course): void {
            $locked = LearningCourse::query()->whereKey($course->id)->lockForUpdate()->firstOrFail();
            abort_if($locked->hasEnrollments(), 409,
                'This course has enrolled learners. Archive it instead.');
            abort_if($locked->isAiManaged(), 409, 'This course has an AI workspace or release history. Archive it instead.');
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
