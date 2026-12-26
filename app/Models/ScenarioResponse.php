<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\SoftDeletes;

class ScenarioResponse extends Model
{
    use SoftDeletes;

    protected $fillable = [
        'user_id',
        'scenario_id',
        'visibility',
        'parent_id',
        'body',
        'mentions',
        'is_community_helpful',
        'is_question',
        'ai_score',
        'ai_feedback',
        'ai_review_status',
        'ai_review_error_code',
        'likes_count',
        'loves_count',
    ];

    public const PRIVATE_ASSESSMENT_FIELDS = ['ai_score', 'ai_feedback', 'ai_review_status'];

    protected $hidden = [...self::PRIVATE_ASSESSMENT_FIELDS, 'ai_review_error_code'];

    protected function casts(): array
    {
        return [
            'mentions' => 'array',
            'ai_feedback' => 'array',
            'is_community_helpful' => 'boolean',
            'is_question' => 'boolean',
            'ai_score' => 'integer',
            'likes_count' => 'integer',
            'loves_count' => 'integer',
        ];
    }

    /** A deleted first answer still consumed its single review opportunity. */
    public static function hasPriorAnswer(int $scenarioId, int $userId, ?int $beforeId = null): bool
    {
        return self::withTrashed()->where('scenario_id', $scenarioId)->where('user_id', $userId)
            ->whereNull('parent_id')->when($beforeId !== null, fn ($q) => $q->where('id', '<', $beforeId))->exists();
    }

    /** Public discussion counts never include private answers. */
    public function scopePublicWall($query)
    {
        return $query->where(fn ($q) => $q->whereNull('visibility')->orWhereIn('visibility', ['public', 'anonymous']));
    }

    /** Legacy public discussions remain accessible. Growth wall unlocks after answering. */
    public function sharedWith(?int $viewerId): bool
    {
        if ($this->visibility === null) {
            return true;
        }
        if ($this->visibility === 'private' || $viewerId === null) {
            return false;
        }

        return self::query()->where('scenario_id', $this->scenario_id)->where('user_id', $viewerId)->whereNull('parent_id')->exists();
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    public function scenario(): BelongsTo
    {
        return $this->belongsTo(Scenario::class);
    }

    public function parent(): BelongsTo
    {
        return $this->belongsTo(ScenarioResponse::class, 'parent_id');
    }

    public function reactions(): HasMany
    {
        return $this->hasMany(ScenarioResponseReaction::class);
    }

    public function replies(): HasMany
    {
        return $this->hasMany(ScenarioResponse::class, 'parent_id');
    }
}
