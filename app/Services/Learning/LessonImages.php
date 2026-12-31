<?php

namespace App\Services\Learning;

use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Validation\ValidationException;

/** Private instructional images; no new database tables or per-lesson queries. */
final class LessonImages
{
    private array $created = [];

    /** Caller owns the course transaction; files are discarded if that transaction fails. */
    public function apply(array $data, array $files, array $previous = [], bool $keep = false): array
    {
        $existing = array_column($previous, null, 'uid');
        $oldPaths = array_filter(array_column($previous, 'image_path'));
        foreach ($data['lessons'] as $index => &$lesson) {
            $old = $existing[$lesson['uid'] ?? ''] ?? [];
            $oldPath = $old['image_path'] ?? null;
            $path = array_key_exists('image_path', $lesson) ? $lesson['image_path'] : $oldPath;
            if (! array_key_exists('image_url', $lesson) && isset($old['image_url'])) $lesson['image_url'] = $old['image_url'];
            if ($path !== null && $path !== $oldPath) {
                throw ValidationException::withMessages(["lessons.{$index}.image_path" => 'Choose an image belonging to this lesson.']);
            }
            if (isset($files[$index])) {
                $path = $files[$index]->store('learning/lesson-images', 'local');
                if (! $path) {
                    throw ValidationException::withMessages(["lesson_images.{$index}" => 'Could not store the lesson image. Please retry.']);
                }
                $this->created[] = $path;
                $lesson['image_url'] = null;
            } elseif (! empty($lesson['image_url'])) {
                $path = null;
            }
            // Do not add empty image fields to untouched legacy lessons.
            if ($path !== null || array_key_exists('image_path', $lesson)) $lesson['image_path'] = $path;
        }
        unset($lesson);
        $removed = array_values(array_diff($oldPaths, array_filter(array_column($data['lessons'], 'image_path'))));
        // Published versions stay in the course history, so their pictures stay too.
        if ($removed && ! $keep) DB::afterCommit(static function () use ($removed): void {
            try { Storage::disk('local')->delete($removed); } catch (\Throwable $exception) { report($exception); }
        });
        return $data;
    }

    public function discard(): void
    {
        if (! $this->created) return;
        try { Storage::disk('local')->delete($this->created); } catch (\Throwable $exception) { report($exception); }
        $this->created = [];
    }
}
