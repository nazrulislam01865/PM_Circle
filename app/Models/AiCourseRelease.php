<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Support\Carbon;

/**
 * @property int $id
 * @property int $draft_id
 * @property int $revision
 * @property int|null $learning_course_id
 * @property string $title
 * @property string $tier
 * @property string $level
 * @property int $lesson_count
 * @property array<string, mixed> $snapshot
 * @property int|null $published_by
 * @property Carbon|null $archived_at
 * @property int|null $archived_by
 * @property Carbon|null $created_at
 */
final class AiCourseRelease extends Model
{
    protected $guarded = ['id'];

    protected function casts(): array
    {
        return [
            'snapshot' => 'array', 'archived_at' => 'datetime', 'revision' => 'integer', 'lesson_count' => 'integer',
            'draft_id' => 'integer', 'learning_course_id' => 'integer', 'published_by' => 'integer', 'archived_by' => 'integer',
        ];
    }

    /** @return BelongsTo<AiCourseDraft, $this> */
    public function draft(): BelongsTo
    {
        return $this->belongsTo(AiCourseDraft::class, 'draft_id')->withTrashed();
    }

    /** @return BelongsTo<LearningCourse, $this> */
    public function learningCourse(): BelongsTo
    {
        return $this->belongsTo(LearningCourse::class, 'learning_course_id')->withTrashed();
    }

    /** @return BelongsTo<User, $this> */
    public function publisher(): BelongsTo
    {
        return $this->belongsTo(User::class, 'published_by');
    }
}
