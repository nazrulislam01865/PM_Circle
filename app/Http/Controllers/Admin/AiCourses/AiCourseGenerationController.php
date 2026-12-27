<?php

namespace App\Http\Controllers\Admin\AiCourses;

use App\Domain\Learning\AiCourses\AiCoursePresenter;
use App\Domain\Learning\AiCourses\CourseGenerationService;
use App\Http\Controllers\Controller;
use App\Http\Requests\Admin\AiCourses\GenerateAiCourseRequest;
use App\Models\AiCourseDraft;
use App\Models\AiCourseJob;
use Illuminate\Http\RedirectResponse;

/** Outline and lesson-draft jobs. The outcome is shown on the job banner (draft.latestJob). */
final class AiCourseGenerationController extends Controller
{
    public function outline(GenerateAiCourseRequest $request, AiCourseDraft $draft, CourseGenerationService $generation): RedirectResponse
    {
        $job = $generation->queue($draft, 'outline', $request->user(), $request->boolean('retry'));

        return back()->with('status', $this->message($job, 'Outline generation queued.'));
    }

    public function drafts(GenerateAiCourseRequest $request, AiCourseDraft $draft, CourseGenerationService $generation): RedirectResponse
    {
        $lesson = $request->validated('lesson');
        if ($lesson !== null) {
            abort_unless($draft->lessons()->whereKey((int) $lesson)->exists(), 404);
        }
        $job = $generation->queue($draft, 'lessons', $request->user(), $request->boolean('retry'), $lesson === null ? null : (int) $lesson);

        return back()->with('status', $this->message($job, 'Lesson drafting queued. Existing edits are kept.'));
    }

    /** Fill the course page fields that are still blank. Saved text is kept. */
    public function details(GenerateAiCourseRequest $request, AiCourseDraft $draft, CourseGenerationService $generation): RedirectResponse
    {
        $job = $generation->queue($draft, 'details', $request->user(), $request->boolean('retry'));

        return back()->with('status', $this->message($job, 'Writing the missing course page details.'));
    }

    private function message(AiCourseJob $job, string $queued): string
    {
        return match ($job->status) {
            'provider_paused', 'blocked_by_limits' => 'Job not started: '.AiCoursePresenter::jobReason($job),
            'completed' => 'Generation finished. Existing edits were kept.',
            'timed_out' => 'The job timed out. You can retry the same job.',
            'failed' => 'The job failed. Check the job status and AI Setup.',
            default => $queued,
        };
    }
}
