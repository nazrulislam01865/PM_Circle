<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\SoftDeletes;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Support\Facades\Storage;

final class LearningCourse extends Model
{
    use SoftDeletes;

    protected $fillable = [
        'created_by', 'slug', 'title', 'summary', 'overview', 'category', 'level', 'minutes',
        'thumbnail', 'cover_path', 'access_tier', 'objectives', 'outline',
        'lessons', 'archived_at', 'is_published', 'sort_order', 'presentation',
        'practice_question_count', 'practice_duration_minutes', 'practice_enabled', 'certificate_enabled',
    ];

    protected function casts(): array
    {
        return [
            'archived_at' => 'datetime', 'minutes' => 'integer', 'thumbnail' => 'integer',
            'is_published' => 'boolean', 'sort_order' => 'integer',
            'practice_question_count' => 'integer', 'practice_duration_minutes' => 'integer',
            'practice_enabled' => 'boolean', 'certificate_enabled' => 'boolean',
            'presentation' => 'array', 'objectives' => 'array', 'outline' => 'array', 'lessons' => 'array',
        ];
    }

    public function hasEnrollments(): bool
    {
        return \Illuminate\Support\Facades\DB::table('learning_demo_course_enrollments')->where('course_slug', $this->slug)->exists();
    }

    public function isAiManaged(): bool
    {
        return AiCourseRelease::where('learning_course_id', $this->id)->exists() ||
            AiCourseDraft::where('learning_course_id', $this->id)->exists();
    }

    /** Published catalogue, plus deliberately archived courses for that course's own learners. */
    public function scopeVisibleToLearner(\Illuminate\Database\Eloquent\Builder $query, ?int $userId): void
    {
        $query->where(function ($courses) use ($userId): void {
            $courses->where('is_published', true);
            if ($userId !== null) {
                $courses->orWhere(fn ($archived) => $archived->whereNotNull('archived_at')->whereIn('slug',
                    \Illuminate\Support\Facades\DB::table('learning_demo_course_enrollments')->where('user_id', $userId)->select('course_slug')));
            }
        });
    }

    public function questions(): HasMany
    {
        return $this->hasMany(LearningCourseQuestion::class, 'course_id');
    }

    public function resources(): HasMany
    {
        return $this->hasMany(LearningCourseResource::class, 'course_id');
    }

    public function reviews(): HasMany
    {
        return $this->hasMany(LearningCourseReview::class, 'course_id');
    }

    public function recommendations(): \Illuminate\Database\Eloquent\Relations\BelongsToMany
    {
        return $this->belongsToMany(User::class, 'learning_course_recommendations', 'course_id', 'user_id');
    }

    public function presentationData(): array
    {
        $exam = preg_match('/\b(?:exams?|certification|pmp)\b/i', $this->title.' '.$this->category) === 1;
        return array_replace([
            'type' => $exam ? 'Certification preparation' : 'Professional development',
            'tags' => $this->slug === 'pmp-exam-preparation' ? ['PMP®', 'Exam Preparation'] : ($exam ? ['Exam Preparation'] : []),
            'provider_name' => 'PMwaypoint by ITQAN',
            'provider_description' => 'Project management learning and exam preparation resources.',
            'faq' => [],
            'practice_examples' => [],
        ], $this->presentation ?? []);
    }

    /** Public card data; never include enrollment-restricted lesson bodies. */
    public function catalogData(): array
    {
        $attributes = $this->getAttributes();
        return [
            'slug' => $this->slug,
            'title' => $this->title,
            'summary' => mb_strlen((string) $this->summary) > 5000 ? rtrim(mb_substr($this->summary, 0, 4999)).'…' : $this->summary,
            'category' => $this->category,
            'level' => $this->level,
            'minutes' => $this->minutes,
            'thumbnail' => $this->thumbnail,
            'coverUrl' => $this->cover_path ? Storage::disk('public')->url($this->cover_path) : null,
            'accessTier' => $this->access_tier,
            'rating' => isset($attributes['public_rating']) ? round((float) $attributes['public_rating'], 2) : null,
            'reviewCount' => (int) ($attributes['public_review_count'] ?? 0),
            'recommendCount' => (int) ($attributes['recommendations_count'] ?? 0),
        ];
    }
}
