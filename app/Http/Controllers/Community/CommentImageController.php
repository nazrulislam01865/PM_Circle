<?php

namespace App\Http\Controllers\Community;

use App\Http\Controllers\Controller;
use App\Rules\SafeMemberUploadName;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;
use Symfony\Component\HttpFoundation\StreamedResponse;

/** Images attached inside text comments. The comment body carries only the random file name. */
final class CommentImageController extends Controller
{
    private const FOLDER = 'comment-images/';

    public function store(Request $request): JsonResponse
    {
        $file = $request->validate([
            'image' => ['required', 'file', 'image', 'mimes:jpg,jpeg,png,webp,gif', 'extensions:jpg,jpeg,png,webp,gif', new SafeMemberUploadName, 'max:5120', 'dimensions:max_width=8000,max_height=8000'],
        ])['image'];
        $contents = (string) file_get_contents($file->getRealPath());
        $extension = 'gif';
        // Still pictures are re-encoded, which drops camera and location details. GIFs are kept to stay animated.
        if ($file->getMimeType() !== 'image/gif') {
            $image = @imagecreatefromstring($contents);
            if ($image === false) {
                throw ValidationException::withMessages(['image' => 'This image could not be read.']);
            }
            if (imagesx($image) > 1600) {
                $image = imagescale($image, 1600);
            }
            imagepalettetotruecolor($image);
            imagesavealpha($image, true);
            ob_start();
            imagewebp($image, null, 82);
            $contents = (string) ob_get_clean();
            $extension = 'webp';
        }
        $name = Str::uuid().'.'.$extension;
        Storage::disk('local')->put(self::FOLDER.$name, $contents);

        return response()->json(['name' => $name], 201);
    }

    public function show(string $name): StreamedResponse
    {
        abort_unless(Storage::disk('local')->exists(self::FOLDER.$name), 404);

        return Storage::disk('local')->response(self::FOLDER.$name, $name, [
            'Cache-Control' => 'public, max-age=31536000, immutable', 'X-Content-Type-Options' => 'nosniff',
        ]);
    }
}
