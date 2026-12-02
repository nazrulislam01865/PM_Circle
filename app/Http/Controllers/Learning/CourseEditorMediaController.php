<?php

namespace App\Http\Controllers\Learning;

use App\Domain\Billing\Queries\CurrentMemberPlan;
use App\Http\Controllers\Controller;
use App\Models\LearningCourse;
use App\Services\Learning\CourseAccess;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Storage;
use Illuminate\Validation\Rule;
use Symfony\Component\HttpFoundation\StreamedResponse;

/** Store public editorial images and private instructional images separately. */
final class CourseEditorMediaController extends Controller
{
    public function upload(Request $request, LearningCourse $course): JsonResponse
    {
        abort_unless($request->user()?->is_admin, 403);
        $data = $request->validate([
            'scope' => ['required', Rule::in(['public', 'lesson'])],
            'image' => ['required', 'image', 'mimes:jpg,jpeg,png,webp', 'max:5120', 'dimensions:max_width=4096,max_height=4096'],
        ]);
        $path = $request->file('image')->store("learning/editor-media/{$course->id}/{$data['scope']}", 'local');
        if (! $path) return response()->json(['message' => 'Could not store the image. Please retry.'], 503);
        return response()->json(['url' => route('learning.editor-media.show', ['course' => $course->id, 'scope' => $data['scope'], 'filename' => basename($path)], false)], 201);
    }

    public function show(Request $request, LearningCourse $course, string $scope, string $filename, CourseAccess $access, CurrentMemberPlan $plans): StreamedResponse
    {
        abort_unless(in_array($scope, ['public', 'lesson'], true) && preg_match('/^[A-Za-z0-9]{40}\.(?:jpg|jpeg|png|webp)$/D', $filename), 404);
        $admin = $request->user()?->is_admin && $request->user()->hasVerifiedEmail();
        abort_unless($admin || ($course->is_published && ($scope === 'public' || $access->canRead($request, $course, $plans))), 404);
        $path = "learning/editor-media/{$course->id}/{$scope}/{$filename}";
        $disk = Storage::disk('local');
        abort_unless($disk->exists($path), 404);
        $type = match (pathinfo($filename, PATHINFO_EXTENSION)) { 'png' => 'image/png', 'webp' => 'image/webp', default => 'image/jpeg' };
        return $disk->response($path, null, ['Content-Type' => $type, 'X-Content-Type-Options' => 'nosniff', 'Cache-Control' => 'private, no-store']);
    }
}
