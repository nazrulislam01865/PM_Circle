<?php

namespace App\Domain\Learning\AiCourses;

use App\Models\AiCourseDraft;
use Illuminate\Support\Facades\Storage;

/** Only server-created, draft-owned WebP images may cross the authoring/release boundary. */
final class CourseCoverAsset
{
    // Public copies belong to immutable releases, not to the manual editor's disposable cover uploads.
    public const RELEASE_DIRECTORY = 'learning/course-covers/releases/';

    public const NOT_READY = 'Generate a current course cover before approving or publishing this course.';

    public static function version(AiCourseDraft $draft): string
    {
        return hash('sha256', implode('|', [$draft->id, $draft->cover_image_path, $draft->cover_attempt, $draft->cover_source_hash]));
    }

    /** The encoder has already normalized the image. Never accept a disk, file path or MIME type from the browser. */
    public static function bytes(AiCourseDraft $draft): ?string
    {
        return self::bytesAt($draft, (string) $draft->cover_image_path);
    }

    public static function bytesAt(AiCourseDraft $draft, string $path): ?string
    {
        if (! CourseCoverWorkflow::ownsPath($draft, $path)) {
            return null;
        }
        $disk = Storage::disk('local');
        if (! $disk->exists($path) || $disk->size($path) > 16 * 1024 * 1024) {
            return null;
        }
        $bytes = $disk->get($path);
        if (! is_string($bytes) || $bytes === '' || (@getimagesizefromstring($bytes)[2] ?? null) !== IMAGETYPE_WEBP) {
            return null;
        }

        return $bytes;
    }
}
