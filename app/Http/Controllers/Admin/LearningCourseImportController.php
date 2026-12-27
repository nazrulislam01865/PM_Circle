<?php

namespace App\Http\Controllers\Admin;

use App\Domain\Learning\AiCourses\CourseCoverAsset;
use App\Http\Controllers\Controller;
use App\Http\Requests\Admin\SaveLearningCourseRequest;
use App\Models\LearningCourse;
use App\Services\Learning\CourseBulkImporter;
use App\Services\Learning\CourseDraftReview;
use App\Support\Admin\CourseMasterData;
use App\Support\Admin\StaffAccess;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;
use Inertia\Inertia;
use Inertia\Response;
use Symfony\Component\HttpFoundation\BinaryFileResponse;
use Throwable;

final class LearningCourseImportController extends Controller
{
    public function create(Request $request): Response
    {
        $ids = array_keys(array_filter($request->session()->get('course_import_drafts', []), fn ($draft) => ($draft['owner'] ?? null) === $request->user()->id));
        return Inertia::render('admin/LearningCourseImport', ['dropdowns' => CourseMasterData::options(), 'drafts' => $ids ? LearningCourse::query()->whereIn('id', $ids)->where('is_published', false)->get(['id', 'title']) : []]);
    }

    // Retain the existing direct import contract for integrations.
    public function store(Request $request, CourseBulkImporter $importer): RedirectResponse
    {
        $data = $request->validate(['file' => ['required', 'file', 'extensions:json,xlsx', 'mimes:json,txt,xlsx', 'max:5120'], 'category' => ['nullable', 'string', 'max:100'], 'access_tier' => ['nullable', 'string', 'max:20']]);
        $count = $importer->import($data['file'], array_filter(['category' => $data['category'] ?? '', 'access_tier' => $data['access_tier'] ?? '']), $request->user()->id);
        return redirect()->route('admin.learning-courses.index', ['status' => 'draft'])->with('status', "Imported {$count} draft courses. Review each course before publishing.");
    }

    public function validateWorkbook(Request $request, CourseBulkImporter $importer): JsonResponse
    {
        $data = $request->validate(['sample' => ['sometimes', 'boolean'], 'file' => ['required_unless:sample,1', 'nullable', 'file', 'extensions:json,xlsx', 'mimes:json,txt,xlsx', 'max:5120'], 'category' => ['nullable', 'string', 'max:100'], 'access_tier' => ['nullable', 'string', 'max:20']]);
        $sample = $request->boolean('sample');
        $file = $sample ? new UploadedFile(resource_path('templates/scrum-course-sample.xlsx'), 'PMwaypoint_Scrum_Foundations_2020_Bulk_Upload.xlsx', null, null, true) : $data['file'];
        $defaults = array_filter(['category' => $data['category'] ?? '', 'access_tier' => $data['access_tier'] ?? '']);
        if ($sample) $defaults += ['category' => 'Agile & Scrum', 'access_tier' => 'free'];
        $validated = $importer->validateFile($file, $defaults);
        $token = (string) Str::uuid();
        $key = 'course-import:'.$request->user()->id.':'.$token;
        if ($previous = $request->session()->get('course_import_token')) Cache::forget('course-import:'.$request->user()->id.':'.$previous);
        if (! Cache::put($key, $validated, now()->addMinutes(30))) throw ValidationException::withMessages(['file' => 'Could not retain the validated workbook. Please retry.']);
        $request->session()->put('course_import_token', $token);
        $stats = array_fill_keys(['modules', 'lessons', 'practiceScenarios', 'readingSections', 'takeaways', 'cueCards', 'glossary', 'lessonQa', 'questions', 'references'], 0);
        foreach ($validated as [, $course, $attachments]) {
            $stats['modules'] += count($course['outline']);
            $stats['lessons'] += count($course['lessons']);
            $stats['practiceScenarios'] += count(array_filter(array_column($course['lessons'], 'practice_scenario')));
            $stats['lessonQa'] += array_sum(array_map(fn ($lesson) => count($lesson['faq'] ?? []), $course['lessons']));
            $stats['glossary'] += array_sum(array_map(fn ($lesson) => count($lesson['glossary'] ?? []), $course['lessons']));
            $stats['cueCards'] += array_sum(array_map(fn ($lesson) => count($lesson['cue_cards'] ?? []), $course['lessons']));
            $stats['questions'] += array_sum(array_map(fn ($lesson) => count($lesson['questions']), $attachments));
            $stats['readingSections'] += array_sum(array_map(fn ($lesson) => count($lesson['reading_sections'] ?? []), $course['lessons']));
            $stats['takeaways'] += array_sum(array_map(fn ($lesson) => isset($lesson['takeaway_rows']) ? count($lesson['takeaway_rows']) : count(array_filter(array_intersect_key($lesson, array_flip(['takeaway', 'example', 'application', 'when_to_apply'])))), $course['lessons']));
            $stats['references'] += array_sum(array_map(fn ($lesson) => isset($lesson['reference_citations']) ? count($lesson['reference_citations']) : (empty($lesson['references']) ? 0 : 1), $course['lessons'])) + array_sum(array_map(fn ($lesson) => count($lesson['links']), $attachments));
        }
        return response()->json(['token' => $token, 'filename' => $file->getClientOriginalName(), 'count' => count($validated), 'stats' => $stats]);
    }

    public function createDrafts(Request $request, CourseBulkImporter $importer): JsonResponse
    {
        $data = $request->validate(['token' => ['required', 'uuid']]);
        $token = $data['token'];
        $key = 'course-import:'.$request->user()->id.':'.$token;
        if ($request->session()->get('course_import_token') !== $token || ! ($validated = Cache::get($key))) {
            throw ValidationException::withMessages(['file' => 'Validation expired. Upload and validate the workbook again.']);
        }
        $ids = $importer->createDrafts($validated, $request->user()->id);
        $drafts = $request->session()->get('course_import_drafts', []);
        foreach ($ids as $index => $id) $drafts[$id] = ['owner' => $request->user()->id, 'reviewed' => null, 'sourceIds' => $validated[$index][3] ?? []];
        $request->session()->put('course_import_drafts', $drafts);
        $request->session()->forget('course_import_token');
        Cache::forget($key);
        if (! StaffAccess::allows($request->user(), 'courses.edit_all') && ! StaffAccess::allows($request->user(), 'courses.edit_own')) {
            return response()->json(['url' => route('admin.learning-courses.index', ['status' => 'draft'], false)]);
        }
        return response()->json(['url' => route('admin.learning-courses.import.review', $ids[0], false)]);
    }

    private function assertDraft(Request $request, LearningCourse $course): void
    {
        abort_unless($request->session()->get('course_import_drafts.'.$course->id.'.owner') === $request->user()->id, 404);
    }

    public function review(Request $request, LearningCourse $course, CourseDraftReview $review): Response|RedirectResponse
    {
        $this->assertDraft($request, $course);
        if ($course->is_published) return redirect()->route('admin.learning-courses.edit', $course);
        $payload = $review->payload($course);
        $ids = array_keys(array_filter($request->session()->get('course_import_drafts', []), fn ($draft) => ($draft['owner'] ?? null) === $request->user()->id));
        return Inertia::render('admin/LearningCourseEditor', [
            'dropdowns' => CourseMasterData::options(['course_category' => $course->category, 'course_level' => $course->level, 'course_access' => $course->access_tier]),
            'course' => ['id' => $course->id, ...$course->catalogData(), 'overview' => $course->overview, 'presentation' => $course->presentationData(), 'sortOrder' => $course->sort_order, 'objectives' => $course->objectives, 'outline' => $course->outline, 'lessons' => $payload['lessons'], 'isPublished' => false, 'certificateEnabled' => $course->certificate_enabled, 'practiceEnabled' => $course->practice_enabled, 'practiceQuestionCount' => $course->practice_question_count, 'practiceDurationMinutes' => $course->practice_duration_minutes],
            'bulkReview' => ['documents' => $payload['draft_documents_state'], 'sourceIds' => $request->session()->get('course_import_drafts.'.$course->id.'.sourceIds', []), 'revision' => $review->fingerprint($payload), 'drafts' => LearningCourse::query()->whereIn('id', $ids)->where('is_published', false)->get(['id', 'title'])],
        ]);
    }

    public function saveReview(SaveLearningCourseRequest $request, LearningCourse $course, CourseDraftReview $review, \App\Services\Learning\LessonImages $images): JsonResponse
    {
        $this->assertDraft($request, $course);
        $meta = $request->validate(['revision' => ['required', 'string', 'size:64'], 'finalize' => ['required', 'boolean']]);
        $documents = $request->validate([
            'draft_documents' => ['sometimes', 'array', 'max:20'],
            'draft_documents.*' => ['array', 'list', 'max:20'],
            'draft_documents.*.*' => ['array:title,description,file'],
            'draft_documents.*.*.title' => ['required', 'string', 'max:200'],
            'draft_documents.*.*.description' => ['nullable', 'string', 'max:10000'],
            'draft_documents.*.*.file' => ['required', 'file', 'mimes:pdf,doc,docx,ppt,pptx,xls,xlsx', 'extensions:pdf,doc,docx,ppt,pptx,xls,xlsx', 'max:10240'],
        ])['draft_documents'] ?? [];
        if ($documents && (! in_array('file', CourseMasterData::values()['course_resource_kind'] ?? [], true) || array_sum(array_map('count', $documents)) > 20)) {
            throw ValidationException::withMessages(['draft_documents' => 'Document uploads are disabled or exceed 20 files per save.']);
        }
        foreach ($documents as $index => $items) {
            $lesson = $request->input('lessons.'.$index);
            if (! is_int($index) || ! is_array($lesson) || empty($lesson['section_title']) || empty($lesson['topic_title'])) {
                throw ValidationException::withMessages(['draft_documents' => 'Select a valid lesson for every document.']);
            }
        }
        $storedDocuments = [];
        $cover = $request->file('cover_image')?->store('learning/course-covers', 'public');
        if ($request->hasFile('cover_image') && ! $cover) throw ValidationException::withMessages(['cover_image' => 'Could not store the image. Please retry.']);
        $previousCover = null;
        $lessonImages = [];
        $savedDocuments = [];
        $practiceExamples = [];
        try {
            $revision = DB::transaction(function () use ($course, $request, $review, $meta, $cover, &$previousCover, $images, &$lessonImages, $documents, &$storedDocuments, &$savedDocuments, &$practiceExamples): string {
                $locked = LearningCourse::query()->whereKey($course->id)->lockForUpdate()->firstOrFail();
                $review->ensureEditable($locked);
                if (! hash_equals($review->fingerprint($review->payload($locked)), $meta['revision'])) throw ValidationException::withMessages(['course' => 'The draft changed in another window. Reload it before saving.']);
                $data = $images->apply($request->safe()->except(['cover_image', 'lesson_images', 'lesson_image_indices']), $request->file('lesson_images', []), $locked->lessons ?? []);
                $review->save($locked, $data);
                foreach ($documents as $index => $items) {
                    $lesson = $locked->lessons[$index];
                    foreach ($items as $i => $document) {
                        $file = $document['file'];
                        $path = $file->store('learning/course-resources/'.$locked->id, 'local');
                        if (! $path) throw ValidationException::withMessages(["draft_documents.{$index}.{$i}.file" => 'Could not store the document. Please retry.']);
                        $storedDocuments[] = $path;
                        $locked->resources()->create(['lesson_uid' => $lesson['uid'], 'section_title' => $lesson['section_title'], 'title' => $document['title'], 'description' => $document['description'] ?? null, 'kind' => 'file', 'file_path' => $path, 'original_name' => $file->getClientOriginalName(), 'is_published' => true]);
                    }
                }
                $lessonImages = array_map(fn ($lesson) => ['uid' => $lesson['uid'], 'image_path' => $lesson['image_path'] ?? null, 'image_url' => $lesson['image_url'] ?? null], $locked->lessons ?? []);
                if ($cover) { $previousCover = $locked->cover_path; $locked->update(['cover_path' => $cover]); }
                $savedPayload = $review->payload($locked);
                $savedDocuments = $savedPayload['draft_documents_state'];
                $practiceExamples = $savedPayload['presentation']['practice_examples'] ?? [];
                return $review->fingerprint($savedPayload);
            });
        } catch (Throwable $exception) {
            $images->discard();
            if ($storedDocuments) Storage::disk('local')->delete($storedDocuments);
            if ($cover) Storage::disk('public')->delete($cover);
            throw $exception;
        }
        if ($cover && $previousCover && ! str_starts_with($previousCover, CourseCoverAsset::RELEASE_DIRECTORY)) Storage::disk('public')->delete($previousCover);
        $request->session()->put('course_import_drafts.'.$course->id.'.reviewed', $meta['finalize'] ? $revision : null);
        return response()->json(['revision' => $revision, 'documents' => $savedDocuments, 'lessonImages' => $lessonImages, 'practiceExamples' => $practiceExamples, 'coverUrl' => ($cover ?: $course->cover_path) ? Storage::disk('public')->url($cover ?: $course->cover_path) : null, 'url' => $meta['finalize'] ? route('admin.learning-courses.import.finalize', $course, false) : null]);
    }

    public function finalize(Request $request, LearningCourse $course, CourseDraftReview $review): Response|RedirectResponse
    {
        $this->assertDraft($request, $course);
        if ($course->is_published) return redirect()->route('admin.learning-courses.index');
        $data = $review->payload($course);
        $revision = $review->fingerprint($data);
        if ($request->session()->get('course_import_drafts.'.$course->id.'.reviewed') !== $revision) return redirect()->route('admin.learning-courses.import.review', $course)->with('status', 'Save and validate the draft before finalizing.');
        return Inertia::render('admin/LearningCourseFinalize', ['course' => ['id' => $course->id, 'title' => $course->title, 'summary' => $course->summary, 'access' => $course->access_tier], 'stats' => $review->stats($data), 'revision' => $revision]);
    }

    public function publish(Request $request, LearningCourse $course, CourseDraftReview $review): JsonResponse
    {
        $this->assertDraft($request, $course);
        $data = $request->validate(['revision' => ['required', 'string', 'size:64']]);
        DB::transaction(function () use ($request, $course, $review, $data): void {
            $locked = LearningCourse::query()->whereKey($course->id)->lockForUpdate()->firstOrFail();
            if ($locked->is_published) return;
            $review->ensureEditable($locked);
            $payload = $review->payload($locked);
            $revision = $review->fingerprint($payload);
            if ($request->session()->get('course_import_drafts.'.$course->id.'.reviewed') !== $revision || ! hash_equals($revision, $data['revision'])) throw ValidationException::withMessages(['course' => 'The draft changed. Return to the editor and validate again.']);
            $review->verify($locked, $payload);
            $locked->update(['is_published' => true]);
        });
        $request->session()->forget('course_import_drafts.'.$course->id);
        $request->session()->flash('status', 'Course published successfully.');
        $ids = array_keys(array_filter($request->session()->get('course_import_drafts', []), fn ($draft) => ($draft['owner'] ?? null) === $request->user()->id));
        $next = $ids ? LearningCourse::query()->whereIn('id', $ids)->where('is_published', false)->value('id') : null;
        return response()->json(['url' => $next ? route('admin.learning-courses.import.review', $next, false) : route('admin.learning-courses.index', [], false)]);
    }

    public function template(): BinaryFileResponse
    {
        return response()->download(app(\App\Services\Learning\CourseWorkbookTemplate::class)->create(), 'PMwaypoint_Course_Import_Template.xlsx', ['Content-Type' => 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'])->deleteFileAfterSend(true);
    }

    public function sample(): BinaryFileResponse
    {
        return response()->download(resource_path('templates/scrum-course-sample.xlsx'), 'PMwaypoint_Scrum_Foundations_2020_Bulk_Upload.xlsx');
    }
}
