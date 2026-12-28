<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Support\Carbon;

/**
 * @property int $id
 * @property int $draft_id
 * @property int $position
 * @property string $uid
 * @property string $title
 * @property string $module
 * @property string $outcome
 * @property int $minutes
 * @property string $seed
 * @property array<string, mixed>|null $content
 * @property array<string, mixed>|null $starter
 * @property array<string, array{by: int, at: string}>|null $approved_visuals
 * @property Carbon|null $reviewed_at
 * @property int|null $reviewed_by
 */
final class AiCourseLesson extends Model
{
    protected $guarded = ['id'];

    protected function casts(): array
    {
        return [
            'content' => 'array', 'starter' => 'array', 'approved_visuals' => 'array', 'reviewed_at' => 'datetime',
            'position' => 'integer', 'minutes' => 'integer', 'draft_id' => 'integer', 'reviewed_by' => 'integer',
        ];
    }

    /** @return BelongsTo<AiCourseDraft, $this> */
    public function draft(): BelongsTo
    {
        return $this->belongsTo(AiCourseDraft::class, 'draft_id');
    }
}
