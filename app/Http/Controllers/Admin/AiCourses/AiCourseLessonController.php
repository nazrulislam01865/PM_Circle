<?php

namespace App\Http\Controllers\Admin\AiCourses;

use App\Domain\Learning\AiCourses\CourseOutlineService;
use App\Domain\Learning\AiCourses\CourseReviewWorkflow;
use App\Domain\Learning\AiCourses\LessonVisuals;
use App\Http\Controllers\Controller;
use App\Http\Requests\Admin\AiCourses\MoveAiCourseLessonRequest;
use App\Http\Requests\Admin\AiCourses\SaveAiCourseLessonContentRequest;
use App\Http\Requests\Admin\AiCourses\SaveAiCourseLessonRequest;
use App\Models\AiCourseDraft;
use App\Models\AiCourseLesson;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;

final class AiCourseLessonController extends Controller
{
    use RespondsWithWarning;

    public function store(AiCourseDraft $draft, CourseOutlineService $outline): RedirectResponse
    {
        return $this->saved($outline->addBlank($draft), 'Blank lesson added. Add its outcome and content.');
    }

    public function update(SaveAiCourseLessonRequest $request, AiCourseDraft $draft, AiCourseLesson $lesson, CourseOutlineService $outline): RedirectResponse
    {
        return $this->saved($outline->update($draft, $lesson, $request->validated()), 'Lesson outline saved.');
    }

    public function move(MoveAiCourseLessonRequest $request, AiCourseDraft $draft, AiCourseLesson $lesson, CourseOutlineService $outline): RedirectResponse
    {
        return $this->saved($outline->move($draft, $lesson, $request->validated('direction')), 'Lesson order saved.');
    }

    public function destroy(AiCourseDraft $draft, AiCourseLesson $lesson, CourseOutlineService $outline): RedirectResponse
    {
        return $this->saved($outline->remove($draft, $lesson), 'Lesson removed from the draft.');
    }

    public function content(SaveAiCourseLessonContentRequest $request, AiCourseDraft $draft, AiCourseLesson $lesson, CourseReviewWorkflow $workflow): RedirectResponse
    {
        return $this->saved($workflow->saveContent($draft, $lesson, $request->validated()), 'Lesson content saved.');
    }

    /** A person approves or removes the visuals AI put into a lesson. */
    public function visuals(Request $request, AiCourseDraft $draft, AiCourseLesson $lesson, LessonVisuals $visuals): RedirectResponse
    {
        $data = $request->validate(['action' => ['required', 'in:approve,remove,reject'], 'visuals' => ['required', 'array', 'min:1', 'max:60'], 'visuals.*' => ['required', 'string', 'distinct', 'max:24']]);
        $visuals->decide($draft, $lesson, $request->user(), $data['action'], $data['visuals']);

        return $this->saved(null, match ($data['action']) {
            'approve' => 'Approved.', 'reject' => 'Rejected. Learners will not see it.', default => 'Visual removed. Check the sentence that introduced it.' });
    }

    public function review(Request $request, AiCourseDraft $draft, AiCourseLesson $lesson, CourseReviewWorkflow $workflow): RedirectResponse
    {
        $result = $workflow->toggleReview($draft, $lesson, $request->user());

        return $this->saved($result['warning'], $result['reviewed'] ? 'Lesson reviewed.' : 'Lesson reopened.');
    }
}
