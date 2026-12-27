<?php

namespace App\Http\Controllers\Admin\AiCourses;

use App\Domain\Learning\AiCourses\CourseBriefService;
use App\Domain\Learning\AiCourses\CoursePublisher;
use App\Domain\Learning\AiCourses\CourseReviewWorkflow;
use App\Domain\Learning\AiCourses\CourseStructureCheck;
use App\Domain\Learning\AiCourses\CourseStage;
use App\Http\Controllers\Controller;
use App\Http\Requests\Admin\AiCourses\ApproveAiCourseRequest;
use App\Http\Requests\Admin\AiCourses\StoreAiCourseRequest;
use App\Http\Requests\Admin\AiCourses\UpdateAiCourseBriefRequest;
use App\Http\Requests\Admin\AiCourses\UpdateAiCourseDetailsRequest;
use App\Http\Requests\Admin\AiCourses\UpdateAiCourseSettingsRequest;
use App\Models\AiCourseDraft;
use App\Models\AiCourseSettings;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;

final class AiCourseDraftController extends Controller
{
    use RespondsWithWarning;

    public function store(StoreAiCourseRequest $request, CourseBriefService $briefs): RedirectResponse
    {
        $draft = $briefs->create($request->user(), $request->validated());

        return redirect()->route('admin.ai-courses.workspace', ['draft' => $draft->id, 'step' => 2])->with('status', 'Course draft created.');
    }

    public function updateBrief(UpdateAiCourseBriefRequest $request, AiCourseDraft $draft, CourseBriefService $briefs): RedirectResponse
    {
        return $this->saved($briefs->update($draft, $request->validated()), 'Course brief saved.');
    }

    public function updateDetails(UpdateAiCourseDetailsRequest $request, AiCourseDraft $draft, CourseBriefService $briefs): RedirectResponse
    {
        return $this->saved($briefs->updateDetails($draft, $request->validated()), 'Course page details saved.');
    }

    public function checks(AiCourseDraft $draft, CourseStructureCheck $checks): RedirectResponse
    {
        CourseStage::requireStep($draft, 3);
        $qa = $checks->run($draft);

        // Approved quirk fix: a failed check is reported as an error, not a success toast.
        return $qa['passing']
            ? back()->with('status', 'Structure checks passed. Human review is still required.')
            : back()->withErrors(['checks' => 'Checks finished. Review the missing items.']);
    }

    public function submit(AiCourseDraft $draft, CourseReviewWorkflow $workflow): RedirectResponse
    {
        $workflow->submit($draft);

        return redirect()->route('admin.ai-courses.workspace', ['draft' => $draft->id, 'step' => 4])->with('status', 'Sent to the review queue.');
    }

    public function approve(ApproveAiCourseRequest $request, AiCourseDraft $draft, CourseReviewWorkflow $workflow): RedirectResponse
    {
        $workflow->approve($draft, $request->user(), $request->validated('cover_version'));

        return redirect()->route('admin.ai-courses.workspace', ['draft' => $draft->id, 'step' => 5])
            ->with('status', 'Course version approved. An Admin with publishing access can now publish it.');
    }

    public function publish(Request $request, AiCourseDraft $draft, CoursePublisher $publisher): RedirectResponse
    {
        $category = $request->validate(['category' => ['nullable', 'string', 'max:255']])['category'] ?? null;
        $publisher->publish($draft, $request->user(), $category);

        return redirect()->route('admin.ai-courses.workspace', ['draft' => $draft->id, 'step' => 5])
            ->with('status', 'Published to the course catalogue.');
    }

    public function reopen(AiCourseDraft $draft, CourseReviewWorkflow $workflow): RedirectResponse
    {
        $workflow->reopen($draft);

        return redirect()->route('admin.ai-courses.workspace', ['draft' => $draft->id])
            ->with('status', 'Draft reopened. Published versions are unchanged.');
    }

    public function destroy(Request $request, AiCourseDraft $draft, CourseReviewWorkflow $workflow): RedirectResponse
    {
        $workflow->discard($draft, $request->user());

        return redirect()->route('admin.ai-courses.index')->with('status', 'Draft discarded.');
    }

    public function settings(UpdateAiCourseSettingsRequest $request): RedirectResponse
    {
        AiCourseSettings::current()->forceFill([...$request->validated(), 'updated_by' => $request->user()->id])->save();

        return back()->with('status', 'Generation settings saved.');
    }
}
