<?php

namespace App\Http\Controllers\Admin\AiCourses;

use App\Domain\AI\Support\AiFailure;
use App\Domain\Learning\AiCourses\CourseAccess;
use App\Domain\Learning\AiCourses\CourseAiEditor;
use App\Domain\Learning\AiCourses\CourseAiSettings;
use App\Http\Controllers\Controller;
use App\Models\AiCourseDraft;
use App\Models\AiCourseLesson;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/** "Edit with AI": answers with the changed text only. The editor shows it, and the person saves it or not. */
final class AiCourseEditController extends Controller
{
    public function lesson(Request $request, AiCourseDraft $draft, AiCourseLesson $lesson, CourseAiEditor $editor): JsonResponse
    {
        abort_unless(CourseAccess::canEdit($request->user(), $draft), 403);

        return $this->answer(fn (): array => $editor->lesson($draft, $lesson, $request->validate(CourseAiEditor::rules(true))));
    }

    public function library(Request $request, CourseAiEditor $editor): JsonResponse
    {
        abort_unless(CourseAccess::canEdit($request->user()), 403);

        return $this->answer(fn (): array => $editor->library($request->validate(CourseAiEditor::rules(false))));
    }

    private function answer(callable $edit): JsonResponse
    {
        // The provider may take longer than PHP allows an ordinary page.
        set_time_limit(90);
        try {
            return response()->json($edit());
        } catch (AiFailure $failure) {
            return response()->json(['message' => match ($failure->safeCode) {
                'INVALID_AI_RESPONSE', 'INCOMPLETE_AI_RESPONSE' => 'AI did not return usable text. Try again, or ask for a smaller change.',
                'AI_REFUSED' => 'AI declined this request. Describe the change in another way.',
                'PROVIDER_STATUS_UNKNOWN' => 'AI took too long to answer. Try again with a smaller change.',
                default => CourseAiSettings::message($failure->safeCode),
            }], 503);
        }
    }
}
