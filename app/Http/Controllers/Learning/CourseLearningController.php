<?php

namespace App\Http\Controllers\Learning;

use App\Domain\Billing\Queries\CurrentMemberPlan;
use App\Domain\Learning\Queries\CourseCertificateData;
use App\Domain\Learning\Queries\DemoCourseCatalog;
use App\Http\Controllers\Controller;
use App\Models\LearningCourse;
use App\Models\LearningCourseQuestion;
use App\Models\LearningCourseResource;
use App\Services\Learning\CourseAccess;
use App\Services\Learning\CourseLessonProgress;
use App\Services\Learning\LessonInteractions;
use App\Services\Learning\ReviewComments;
use App\Http\Requests\Learning\LessonInteractionRequest;
use Illuminate\Validation\ValidationException;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Inertia\Inertia;
use Inertia\Response;

final class CourseLearningController extends Controller
{
    public function index(Request $request, CurrentMemberPlan $plans, CourseLessonProgress $progress): Response
    {
        $member = $this->member($request);
        return Inertia::render('learning/MyLearning', [
            'courses' => $member ? $progress->enrolledCourses($member, $plans->code($member)) : [],
            'isMember' => (bool) $member,
            'readingLibrary' => $member && $request->query('view') === 'notes'
                ? app(\App\Services\Learning\CourseReadingLibrary::class)->page($member, $plans->code($member), max(1, min(100000, $request->integer('page', 1))))
                : null,
        ]);
    }

    public function certificates(Request $request): Response
    {
        $member = $this->member($request);
        return Inertia::render('learning/Certificates', [
            'certificates' => $member ? DB::table('learning_course_certificates')->where('user_id', $member->id)
                ->orderByDesc('issued_at')->orderByDesc('id')->get(['reference', 'member_name', 'course_title', 'issued_at'])->map(fn ($row) => CourseCertificateData::fromRecord($row))->all() : [],
            'isMember' => (bool) $member,
        ]);
    }

    public function certificate(Request $request, string $reference): Response
    {
        abort_unless($this->member($request), 403);
        $row = DB::table('learning_course_certificates')->where('user_id', $request->user()->id)
            ->where('reference', $reference)->first();
        abort_unless($row, 404);
        return Inertia::render('learning/CertificateShow', [
            'certificate' => CourseCertificateData::fromRecord($row),
            'reviewSlug' => LearningCourse::query()->whereKey($row->course_id)->visibleToLearner($request->user()?->id)->value('slug'),
            'print' => $request->boolean('print'),
        ]);
    }

    public function show(Request $request, string $course, int $lesson, CurrentMemberPlan $plans, CourseAccess $access, CourseLessonProgress $progress, DemoCourseCatalog $catalog): Response
    {
        $record = $catalog->findPublished($course, true, $this->member($request)?->id);
        abort_unless($record, 404);
        $lessons = $progress->lessons($record);
        $current = $lessons[$lesson - 1] ?? null;
        abort_unless($current, 404);
        // Public lesson titles are already present in the public course outline.
        // Only enrolled, entitled members receive private material or progress.
        $enrolled = $access->canRead($request, $record, $plans);
        if (! $enrolled) {
            return Inertia::render('learning/Lesson', [
                'course' => [...$record->catalogData(), 'overview' => $record->overview, 'objectives' => $record->objectives ?? []],
                'lesson' => ['title' => $current['title'], 'position' => $lesson, 'completed' => false, 'body' => '', 'key' => ''],
                'progress' => $progress->summary($lessons, collect(), false), 'notes' => '', 'question' => null, 'questions' => [], 'resources' => [],
                'canRead' => false,
            ]);
        }
        $records = $progress->records($request->user(), $record->id);
        $summary = $progress->summary($lessons, $records);
        $questionRecords = $this->question($record, $current)->get(['id', 'prompt', 'options', 'question_type', 'scenario_text', 'scenario_video_url', 'correct_option', 'explanation', 'incorrect_feedback', 'option_explanations', 'revisit_section_order']);
        $questions = $questionRecords->map(fn ($question) => [
            'id' => $question->id, 'prompt' => $question->prompt, 'options' => $question->options, 'questionType' => $question->question_type,
            'scenarioText' => $question->scenario_text, 'scenarioVideoUrl' => $question->scenario_video_url,
        ])->all();
        $pdfAllowed = \App\Domain\Billing\Queries\ModuleAccess::enabled($plans->code($request->user()), 'course_pdf');
        $resources = LearningCourseResource::query()->where('course_id', $record->id)->where('is_published', true)
            ->where(function ($query) {
                $query->where(fn ($link) => $link->whereIn('kind', ['link', 'reference'])->whereNotNull('url')->where('url', '<>', ''))
                    ->orWhere(fn ($file) => $file->where('kind', 'file')->whereNotNull('file_path')->where('file_path', '<>', ''));
            })
            ->where(function ($query) use ($current): void {
                $query->where(function ($section) use ($current): void {
                    $section->whereNull('lesson_uid')->where('section_title', $current['section_title'] ?? $current['title']);
                });
                if (! empty($current['uid'])) {
                    $query->orWhere('lesson_uid', $current['uid']);
                }
            })
            ->orderBy('section_title')->orderBy('title')->get(['id', 'title', 'section_title', 'description', 'kind', 'original_name'])
            ->filter(fn ($resource) => $pdfAllowed || $resource->kind !== 'file' || strtolower(pathinfo($resource->original_name ?? '', PATHINFO_EXTENSION)) !== 'pdf')->values()
            ->map(fn ($resource) => ['id' => $resource->id, 'title' => $resource->title, 'section' => $resource->section_title,
                'description' => $resource->description, 'kind' => $resource->kind,
                'isPdf' => $resource->kind === 'file' && strtolower(pathinfo($resource->original_name ?? '', PATHINFO_EXTENSION)) === 'pdf'])->all();
        $imageUrl = ! empty($current['image_path']) ? route('learning.courses.lesson.image', ['course' => $record->slug, 'lesson' => $lesson], false) : ($current['image_url'] ?? null);
        unset($current['image_path']);
        // The sidebar uses the same course-level reviews and actions as CourseShow.
        // Only load private review details for an enrolled, entitled member.
        $ownReview = $record->reviews()->where('user_id', $request->user()->id)->first(['id', 'rating', 'body', 'is_published', 'comments']);
        $ratingDistribution = $record->public_review_count
            ? $record->reviews()->selectRaw('rating, COUNT(*) AS total')->groupBy('rating')->pluck('total', 'rating')
            : collect();
        $saved = DB::table('learning_demo_course_saves')->where('user_id', $request->user()->id)->where('course_slug', $record->slug)->exists();
        return Inertia::render('learning/Lesson', [
            'course' => [...$record->catalogData(), 'overview' => $record->overview, 'objectives' => $record->objectives ?? []],
            'lesson' => [...$current, 'image_url' => $imageUrl, 'practice_scenario' => ! empty($current['practice_scenario']['question']) && ! empty($current['practice_scenario']['answer']) ? ['question' => $current['practice_scenario']['question']] : null, 'position' => $lesson, 'completed' => $summary['lessons'][$lesson - 1]['completed']],
            'takeawayLabels' => \App\Support\Admin\CourseMasterData::takeawayLabels($current),
            'progress' => $summary, 'notes' => $records->get($current['key'])?->notes ?? '',
            'question' => $questions[0] ?? null, 'questions' => $questions,
            'resources' => array_values(array_filter($resources, fn ($row) => $row['kind'] !== 'reference')),
            'references' => array_values(array_filter($resources, fn ($row) => $row['kind'] === 'reference')), 'canRead' => true,
            'engagement' => [
                'saved' => $saved,
                'recommended' => (bool) $record->viewer_recommended,
                'recommendCount' => (int) $record->recommendations_count,
                'ratingDistribution' => array_map(fn ($rating) => (int) $ratingDistribution->get($rating, 0), range(1, 5)),
                'ownReview' => $ownReview ? [...$ownReview->toArray(), 'comments' => ReviewComments::items($ownReview->comments, $ownReview->body)] : null,
            ],
            'workspace' => app(LessonInteractions::class)->snapshot($request->user(), $record, $current, $questionRecords),
        ]);
    }

    public function image(Request $request, string $course, int $lesson, CurrentMemberPlan $plans, CourseAccess $access): \Symfony\Component\HttpFoundation\StreamedResponse
    {
        $record = $this->course($course, $request->user()?->id);
        $access->ensureEnrolled($request, $record, $plans);
        $path = $record->lessons[$lesson - 1]['image_path'] ?? null;
        abort_unless($path && preg_match('~^learning/lesson-images/[A-Za-z0-9]+\.(?:jpg|jpeg|png|webp)$~i', $path), 404);
        $disk = \Illuminate\Support\Facades\Storage::disk('local');
        abort_unless($disk->exists($path), 404);
        $type = match (strtolower(pathinfo($path, PATHINFO_EXTENSION))) {
            'png' => 'image/png', 'webp' => 'image/webp', default => 'image/jpeg',
        };
        return $disk->response($path, null, ['Content-Type' => $type, 'X-Content-Type-Options' => 'nosniff', 'Cache-Control' => 'private, no-store']);
    }

    public function complete(Request $request, string $course, int $lesson, CurrentMemberPlan $plans, CourseAccess $access, CourseLessonProgress $progress): JsonResponse
    {
        [$record, $current] = $this->authorizedLesson($request, $course, $lesson, $plans, $access, $progress);
        return response()->json($progress->complete($request->user(), $record, $current['key'], function (LearningCourse $lockedCourse, array $lockedLesson) use ($request): void {
            $questions = $this->question($lockedCourse, $lockedLesson)->get();
            $checked = app(LessonInteractions::class)->checked($request->user(), $lockedCourse, $lockedLesson, $questions);
            if (count($checked) !== $questions->count()) {
                throw ValidationException::withMessages(['questions' => 'Check your answer to every question before completing the lesson.']);
            }
        }));
    }

    public function notes(Request $request, string $course, int $lesson, CurrentMemberPlan $plans, CourseAccess $access, CourseLessonProgress $progress): JsonResponse
    {
        [$record, $current] = $this->authorizedLesson($request, $course, $lesson, $plans, $access, $progress);
        $data = $request->validate(['notes' => ['nullable', 'string', 'max:10000']]);
        $progress->saveNotes($request->user(), $record, $current['key'], $data['notes'] ?? null);
        return response()->json(['message' => 'Notes saved.']);
    }

    public function check(Request $request, string $course, int $lesson, CurrentMemberPlan $plans, CourseAccess $access, CourseLessonProgress $progress): JsonResponse
    {
        [$record, $current] = $this->authorizedLesson($request, $course, $lesson, $plans, $access, $progress);
        $data = $request->validate(['question' => ['required', 'integer'], 'option' => ['required', 'string', 'max:10000']]);
        $question = $this->question($record, $current)->whereKey($data['question'])->firstOrFail();
        if (! \App\Services\Learning\QuestionAnswers::validAnswer($question->toArray(), $data['option'])) {
            throw ValidationException::withMessages(['option' => 'Choose an available answer.']);
        }
        return response()->json(app(LessonInteractions::class)->recordCheck($request->user(), $record, $current, $question, $data['option']));
    }

    public function interact(LessonInteractionRequest $request, string $course, int $lesson, CurrentMemberPlan $plans, CourseAccess $access, CourseLessonProgress $progress, LessonInteractions $interactions): JsonResponse
    {
        [$record, $current] = $this->authorizedLesson($request, $course, $lesson, $plans, $access, $progress);
        if (in_array($request->input('action'), ['comment','discussion','review','delete-review','retry','reviews'], true) || $request->input('kind') === 'discussion') {
            abort_unless(\App\Domain\Billing\Queries\ModuleAccess::enabled($plans->code($request->user()), 'course_qa'), 403);
        }
        return response()->json($interactions->act($request->user(), $record, $current, $request->validated()));
    }

    private function member(Request $request): ?\App\Models\User
    {
        $user = $request->user();
        return $user && ! $user->is_admin && $user->status === 'active' && $user->onboarding_step >= 3 && $user->hasVerifiedEmail() ? $user : null;
    }

    private function course(string $slug, ?int $viewerId): LearningCourse
    {
        return LearningCourse::query()->where('slug', $slug)->visibleToLearner($viewerId)->firstOrFail();
    }

    private function authorizedLesson(Request $request, string $course, int $position, CurrentMemberPlan $plans, CourseAccess $access, CourseLessonProgress $progress): array
    {
        $record = $this->course($course, $request->user()?->id);
        $access->ensureEnrolled($request, $record, $plans);
        $data = $request->validate(['lessonKey' => ['required', 'string', 'size:64']]);
        $current = $progress->lessons($record)[$position - 1] ?? null;
        abort_unless($current && hash_equals($current['key'], $data['lessonKey']), 409, 'This lesson has changed. Reload the page.');
        return [$record, $current];
    }

    private function question(LearningCourse $course, array $lesson): \Illuminate\Database\Eloquent\Builder
    {
        return LearningCourseQuestion::query()->where('course_id', $course->id)->where('is_published', true)
            ->where(function ($query) use ($course, $lesson): void {
                $query->whereRaw('1 = 0');
                if (! empty($lesson['uid'])) {
                    $query->orWhere('lesson_uid', $lesson['uid']);
                }
                if ($course->practice_enabled) {
                    $query->orWhere(function ($legacy) use ($lesson): void {
                        $legacy->whereNull('lesson_uid')->where('topic_title', $lesson['topic_title'] ?? $lesson['title']);
                        if (! empty($lesson['section_title'])) {
                            $legacy->where('section_title', $lesson['section_title']);
                        }
                    });
                }
            })->orderBy('id');
    }

}
