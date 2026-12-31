<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Support\Carbon;

/**
 * Saved Course library changes that learners do not see yet.
 *
 * @property int $id
 * @property int $course_id
 * @property array<string, mixed> $payload
 * @property int $base_version
 * @property int|null $updated_by
 * @property Carbon|null $updated_at
 */
final class LearningCourseEdit extends Model
{
    protected $guarded = ['id'];

    protected function casts(): array
    {
        return ['payload' => 'array', 'base_version' => 'integer', 'course_id' => 'integer', 'updated_by' => 'integer'];
    }
}
