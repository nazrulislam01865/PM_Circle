<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Support\Carbon;

/**
 * @property int $id
 * @property int $draft_id
 * @property int|null $lesson_id
 * @property int|null $current_lesson_id
 * @property string $step
 * @property string $status
 * @property int $attempts
 * @property int $estimate_tokens
 * @property int $actual_tokens
 * @property int|null $ai_request_id
 * @property string|null $error_code
 * @property int|null $created_by
 * @property Carbon|null $started_at
 * @property Carbon|null $finished_at
 * @property Carbon|null $created_at
 */
final class AiCourseJob extends Model
{
    public const STATUSES = [
        'queued' => 'Queued', 'running' => 'Running', 'completed' => 'Completed', 'timed_out' => 'Timed out',
        'blocked_by_limits' => 'Blocked by limits', 'provider_paused' => 'Provider paused', 'failed' => 'Failed',
    ];

    protected $guarded = ['id'];

    protected function casts(): array
    {
        return [
            'attempts' => 'integer', 'estimate_tokens' => 'integer', 'actual_tokens' => 'integer',
            'draft_id' => 'integer', 'lesson_id' => 'integer', 'current_lesson_id' => 'integer', 'ai_request_id' => 'integer', 'created_by' => 'integer',
            'started_at' => 'datetime', 'finished_at' => 'datetime',
        ];
    }

    /** @return BelongsTo<AiCourseDraft, $this> */
    public function draft(): BelongsTo
    {
        return $this->belongsTo(AiCourseDraft::class, 'draft_id')->withTrashed();
    }

    /** @return BelongsTo<AiCourseLesson, $this> */
    public function lesson(): BelongsTo
    {
        return $this->belongsTo(AiCourseLesson::class, 'lesson_id');
    }
}
