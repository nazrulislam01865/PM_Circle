<?php

namespace App\Http\Requests\Admin;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;
use App\Support\Admin\CourseMasterData;

final class SaveLearningCourseQuestionRequest extends FormRequest
{
    public function authorize(): bool
    {
        return (bool) $this->user()?->is_admin;
    }

    public function rules(): array
    {
        $outline = $this->route('course')->outline ?? [];
        $sections = collect($outline)->pluck('title')->all();
        $topics = collect($outline)->firstWhere('title', $this->input('section_title'))['topics'] ?? [];
        $current = $this->route('question');
        $choices = CourseMasterData::values($current ? [
            'course_question_kind' => $current->kind,
            'course_question_difficulty' => $current->difficulty,
        ] : []);

        return [
            'code' => ['required', 'string', 'regex:/^[a-zA-Z0-9_-]+$/', 'max:70'],
            'section_title' => ['required', 'string', 'max:200', Rule::in($sections)],
            'topic_title' => ['required', 'string', 'max:200', Rule::in($topics)],
            'lesson_uid' => ['nullable', 'uuid'],
            ...self::contentRules($choices),
            'is_published' => ['required', 'boolean'],
        ];
    }
    public static function contentRules(array $choices): array
    {
        return [
            'kind' => ['required', Rule::in(array_intersect($choices['course_question_kind'], ['question', 'scenario']))],
            'difficulty' => ['required', Rule::in(array_intersect($choices['course_question_difficulty'], ['Easy', 'Moderate', 'Hard']))],
            'scenario_text' => ['nullable', 'string', 'max:10000'],
            'scenario_video_url' => ['nullable', 'url:https', 'max:2000'],
            'prompt' => ['required', 'string', 'max:10000'],
            'options' => ['required', 'array:A,B,C,D'],
            'options.A' => ['required', 'string', 'max:10000'],
            'options.B' => ['required', 'string', 'max:10000'],
            'options.C' => ['required', 'string', 'max:10000'],
            'options.D' => ['required', 'string', 'max:10000'],
            'correct_option' => ['required', Rule::in(['A', 'B', 'C', 'D'])],
            'explanation' => ['nullable', 'string', 'max:10000'],
            'incorrect_feedback' => ['nullable', 'string', 'max:10000'],
            'revisit_section_order' => ['nullable', 'integer', 'between:1,40'],
        ];
    }
}
