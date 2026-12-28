<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\SoftDeletes;
use Illuminate\Support\Carbon;

/**
 * @property int $id
 * @property string $uuid
 * @property int|null $created_by
 * @property string $title
 * @property string $topic
 * @property string $tier
 * @property string $level
 * @property string $audience
 * @property string $blurb
 * @property array<string, mixed>|null $brief
 * @property string $stage
 * @property int $step
 * @property array<string, mixed>|null $qa
 * @property Carbon|null $confirm_facts_at
 * @property Carbon|null $confirm_learner_at
 * @property int|null $approved_by
 * @property Carbon|null $approved_at
 * @property int|null $learning_course_id
 * @property int|null $published_release_id
 * @property Carbon|null $created_at
 * @property Carbon|null $updated_at
 */
final class AiCourseDraft extends Model
{
    use SoftDeletes;

    protected static function booted(): void
    {
        static::addGlobalScope('activeAuthoring', fn ($query) => $query->whereNull('ai_course_drafts.archived_at'));
    }

    protected $guarded = ['id'];

    protected function casts(): array
    {
        return [
            'archived_at' => 'datetime', 'cover_required' => 'boolean', 'cover_request_id' => 'integer',
            'brief' => 'array', 'qa' => 'array', 'step' => 'integer',
            'confirm_facts_at' => 'datetime', 'confirm_learner_at' => 'datetime', 'approved_at' => 'datetime',
            'created_by' => 'integer', 'approved_by' => 'integer', 'learning_course_id' => 'integer', 'published_release_id' => 'integer',
        ];
    }

    /** @return HasMany<AiCourseLesson, $this> */
    public function lessons(): HasMany
    {
        return $this->hasMany(AiCourseLesson::class, 'draft_id')->orderBy('position')->orderBy('id');
    }

    /** @return HasMany<AiCourseJob, $this> */
    public function jobs(): HasMany
    {
        return $this->hasMany(AiCourseJob::class, 'draft_id');
    }

    /** @return HasMany<AiCourseRelease, $this> */
    public function releases(): HasMany
    {
        return $this->hasMany(AiCourseRelease::class, 'draft_id');
    }

    /** @return BelongsTo<LearningCourse, $this> */
    public function learningCourse(): BelongsTo
    {
        return $this->belongsTo(LearningCourse::class, 'learning_course_id')->withTrashed();
    }
}
