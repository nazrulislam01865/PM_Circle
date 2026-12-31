<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Support\Carbon;

/**
 * One published version of a course. Rows are never changed after publishing.
 *
 * @property int $id
 * @property int $course_id
 * @property int $version
 * @property string $source ai|library
 * @property int|null $release_id
 * @property string $title
 * @property int $lesson_count
 * @property array<string, mixed> $snapshot
 * @property list<array{key: string, uid: string|null, title: string}> $lesson_keys
 * @property array<string, mixed>|null $changes
 * @property string|null $note
 * @property bool $notified
 * @property string|null $override_reason
 * @property int|null $published_by
 * @property Carbon $published_at
 */
final class LearningCourseVersion extends Model
{
    protected $guarded = ['id'];

    protected function casts(): array
    {
        return [
            'snapshot' => 'array', 'lesson_keys' => 'array', 'changes' => 'array', 'notified' => 'boolean', 'published_at' => 'datetime',
            'version' => 'integer', 'lesson_count' => 'integer', 'course_id' => 'integer', 'release_id' => 'integer', 'published_by' => 'integer',
        ];
    }
}
