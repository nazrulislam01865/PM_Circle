<?php

namespace App\Http\Controllers\Admin\AiCourses;

use App\Domain\Learning\AiCourses\CourseAccess;
use App\Domain\Learning\AiCourses\LessonPictures;
use App\Http\Controllers\Controller;
use App\Models\AiCourseDraft;
use App\Models\AiCourseLesson;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Storage;
use Symfony\Component\HttpFoundation\StreamedResponse;

/** Private pictures inside the lessons of a course draft: uploads, AI requests and previews. */
final class AiCourseMediaController extends Controller
{
    public function upload(Request $request, AiCourseDraft $draft): JsonResponse
    {
        abort_unless(CourseAccess::canEdit($request->user(), $draft), 403);
        $request->validate(['image' => ['required', 'image', 'mimes:jpg,jpeg,png,webp', 'max:5120', 'dimensions:max_width=4096,max_height=4096']]);
        $path = $request->file('image')->store(LessonPictures::directory($draft->id), 'local');
        if (! $path) return response()->json(['message' => 'Could not store the image. Please retry.'], 503);

        return response()->json(['url' => LessonPictures::url($draft->id, basename($path))], 201);
    }

    public function show(AiCourseDraft $draft, string $filename): StreamedResponse
    {
        abort_unless(preg_match('/^'.LessonPictures::FILENAME.'$/D', $filename) === 1, 404);
        $path = LessonPictures::directory($draft->id).'/'.$filename;
        abort_unless(Storage::disk('local')->exists($path), 404);
        $type = match (pathinfo($filename, PATHINFO_EXTENSION)) { 'png' => 'image/png', 'webp' => 'image/webp', default => 'image/jpeg' };

        return Storage::disk('local')->response($path, null, ['Content-Type' => $type, 'X-Content-Type-Options' => 'nosniff', 'Cache-Control' => 'private, no-store']);
    }

    public function generate(Request $request, AiCourseDraft $draft, AiCourseLesson $lesson, LessonPictures $pictures): RedirectResponse
    {
        $data = $request->validate(['target' => ['required', 'string', 'max:400'], 'description' => ['nullable', 'string', 'max:300'], 'change' => ['nullable', 'string', 'max:500']],
            ['description.max' => 'Keep the picture description within 300 characters.', 'change.max' => 'Describe the change within 500 characters.']);
        $pictures->queue($draft, $lesson, $request->user(), $data['target'], (string) ($data['description'] ?? ''), (string) ($data['change'] ?? ''));

        return back();
    }

    public function restore(Request $request, AiCourseDraft $draft, AiCourseLesson $lesson, LessonPictures $pictures): RedirectResponse
    {
        $data = $request->validate(['target' => ['required', 'string', 'max:400'], 'version' => ['required', 'string', 'regex:/^'.LessonPictures::FILENAME.'$/D']]);
        $pictures->restore($draft, $lesson, $request->user(), $data['target'], $data['version']);

        return back()->with('status', 'Earlier picture restored.');
    }

    /** Make the pictures that are still missing, or remake the ones that do not follow the cover in use. */
    public function generateAll(Request $request, AiCourseDraft $draft, LessonPictures $pictures): RedirectResponse
    {
        $data = $request->validate(['mode' => ['required', 'in:missing,match']]);
        $count = $pictures->queueAll($draft, $request->user(), $data['mode'] === 'match');

        return back()->with('status', $count === 0 ? 'No pictures needed this.' : ($count === 1 ? '1 picture requested.' : "{$count} pictures requested."));
    }
}
