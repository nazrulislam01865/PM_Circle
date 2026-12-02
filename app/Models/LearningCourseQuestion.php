<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

final class LearningCourseQuestion extends Model
{
    protected $fillable = [
        'course_id', 'code', 'section_title', 'topic_title', 'kind', 'difficulty', 'question_type',
        'lesson_uid', 'scenario_text', 'scenario_video_url', 'prompt', 'options', 'correct_option', 'explanation', 'incorrect_feedback', 'option_explanations', 'revisit_section_order', 'is_published',
    ];

    protected function casts(): array
    {
        return ['options' => 'array', 'option_explanations' => 'array', 'is_published' => 'boolean', 'revisit_section_order' => 'integer'];
    }
}
