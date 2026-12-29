<?php

namespace App\Domain\Learning\AiCourses;

use App\Models\AiCourseDraft;
use App\Models\AiCourseLessonPicture;
use Illuminate\Support\Facades\Storage;

/** The one picture every lesson picture of a course follows: its cover, or the first lesson picture when there is no cover. */
final class CourseImageStyle
{
    /** @return array{key: string, bytes: string, cover: bool}|null */
    public static function reference(AiCourseDraft $draft): ?array
    {
        $key = CourseCoverHistory::key($draft);
        if ($key !== null && ($bytes = CourseCoverAsset::bytes($draft)) !== null) {
            return ['key' => $key, 'bytes' => $bytes, 'cover' => true];
        }
        $text = json_encode($draft->lessons()->pluck('content')->all(), JSON_UNESCAPED_SLASHES | JSON_INVALID_UTF8_SUBSTITUTE) ?: '';
        foreach (AiCourseLessonPicture::query()->where('draft_id', $draft->id)->where('status', 'ready')->whereNotNull('filename')->orderBy('id')->limit(100)->pluck('filename') as $filename) {
            if (str_contains($text, $filename) && ($bytes = self::picture($draft->id, $filename)) !== null) {
                return ['key' => $filename, 'bytes' => $bytes, 'cover' => false];
            }
        }

        return null;
    }

    public static function picture(int $draftId, string $filename): ?string
    {
        $path = LessonPictures::directory($draftId).'/'.$filename;
        $disk = Storage::disk('local');

        return preg_match('/^'.LessonPictures::FILENAME.'$/D', $filename) === 1 && $disk->exists($path) ? $disk->get($path) : null;
    }

    /** Why pictures AI chose are not made by themselves yet, or null when they are. */
    public static function waiting(AiCourseDraft $draft): ?string
    {
        if (! CourseCoverHistory::available()) return null;
        if (in_array(CourseCoverWorkflow::state($draft), ['queued', 'running'], true)) return 'cover_pending';
        if (CourseCoverHistory::current($draft)?->approved_at !== null) return null;
        if ($draft->brief['pictures_without_cover'] ?? false) return null;

        return CourseCoverHistory::key($draft) !== null ? 'cover_unapproved' : 'cover_missing';
    }
}
