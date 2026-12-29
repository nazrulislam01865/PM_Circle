<?php

namespace App\Http\Controllers\Admin\AiCourses;

use App\Domain\Learning\AiCourses\CourseCoverAsset;
use App\Domain\Learning\AiCourses\CourseCoverPrompt;
use App\Domain\Learning\AiCourses\CourseCoverWorkflow;
use App\Http\Controllers\Controller;
use App\Models\AiCourseDraft;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;

final class AiCourseCoverController extends Controller
{
    public function generate(Request $request, AiCourseDraft $draft, CourseCoverWorkflow $covers): RedirectResponse
    {
        // Route permissions require course creation; the workflow also checks edit access to this draft.
        $data = $request->validate(['regenerate' => ['sometimes', 'boolean'], 'cover_version' => ['nullable', 'string', 'size:64'],
            'prompt' => ['sometimes', 'nullable', 'string', 'max:'.CourseCoverPrompt::DIRECTION_LENGTH]], ['prompt.max' => 'Keep the cover description within 4,000 characters.']);
        $covers->queue($draft, $request->user(), $request->boolean('regenerate'), $data['cover_version'] ?? null,
            array_key_exists('prompt', $data) ? (string) $data['prompt'] : null);

        return back();
    }

    public function remove(Request $request, AiCourseDraft $draft, CourseCoverWorkflow $covers): RedirectResponse
    {
        $covers->remove($draft, $request->user());

        return back()->with('status', 'Continuing without a cover. You can add one later.');
    }

    public function preview(Request $request, AiCourseDraft $draft): Response
    {
        abort_unless(CourseCoverWorkflow::state($draft) === 'ready', 404);
        if ($request->has('v')) {
            abort_unless(is_string($request->query('v')) && hash_equals(CourseCoverAsset::version($draft), $request->query('v')), 404);
        }
        $bytes = CourseCoverAsset::bytes($draft);
        abort_if($bytes === null, 404);

        return response($bytes, 200, ['Content-Type' => 'image/webp', 'X-Content-Type-Options' => 'nosniff', 'Cache-Control' => 'private, no-store']);
    }
}
