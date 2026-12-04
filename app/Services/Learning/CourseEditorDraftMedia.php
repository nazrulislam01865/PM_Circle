<?php

namespace App\Services\Learning;

use Illuminate\Support\Facades\Storage;
use Illuminate\Validation\ValidationException;

/** Promote private, administrator-owned editor uploads only when the course is saved. */
final class CourseEditorDraftMedia
{
    public const TOKEN = '~\[image=/admin/learning/editor-media/draft/(public|lesson)/([A-Za-z0-9]{40}\.(?:jpg|jpeg|png|webp)),~';

    private array $copied = [];

    public static function directory(int $userId, string $scope): string
    {
        return "learning/editor-media-drafts/{$userId}/{$scope}";
    }

    public function promote(array $data, int $userId, int $courseId): array
    {
        $replace = function (mixed $value, string $scope, string $field) use (&$replace, $userId, $courseId): mixed {
            if (is_array($value)) {
                foreach ($value as $key => $item) $value[$key] = $replace($item, $scope, "{$field}.{$key}");
                return $value;
            }
            if (! is_string($value) || ! str_contains($value, '/admin/learning/editor-media/draft/')) return $value;
            return preg_replace_callback(self::TOKEN, function (array $match) use ($scope, $field, $userId, $courseId): string {
                if ($match[1] !== $scope) throw ValidationException::withMessages([$field => 'The image belongs to a different content area. Insert it again.']);
                $source = self::directory($userId, $scope).'/'.$match[2];
                $target = "learning/editor-media/{$courseId}/{$scope}/{$match[2]}";
                $disk = Storage::disk('local');
                if (! isset($this->copied[$source])) {
                    if (! $disk->exists($source) || ! $disk->copy($source, $target)) {
                        throw ValidationException::withMessages([$field => 'An editor image could not be saved. Insert it again and retry.']);
                    }
                    $this->copied[$source] = $target;
                }
                return "[image=/learning/editor-media/{$courseId}/{$scope}/{$match[2]},";
            }, $value);
        };
        $data['overview'] = $replace($data['overview'], 'public', 'overview');
        foreach ($data['lessons'] as $index => &$lesson) {
            foreach (['body', 'reading_sections', 'learning_outcome', 'transcript', 'takeaway_rows'] as $field) {
                if (isset($lesson[$field])) $lesson[$field] = $replace($lesson[$field], 'lesson', "lessons.{$index}.{$field}");
            }
        }
        unset($lesson);
        return $data;
    }

    public function discard(): void
    {
        if ($this->copied) Storage::disk('local')->delete(array_values($this->copied));
    }

    public function commit(): void
    {
        if ($this->copied) Storage::disk('local')->delete(array_keys($this->copied));
    }
}
