<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Support\Carbon;

/**
 * @property int $id
 * @property int $user_id
 * @property int $course_id
 * @property Carbon $first_viewed_at
 */
final class LearningCourseView extends Model
{
    public $timestamps = false;

    protected $guarded = ['id'];

    protected function casts(): array
    {
        return ['first_viewed_at' => 'datetime', 'user_id' => 'integer', 'course_id' => 'integer'];
    }
}
