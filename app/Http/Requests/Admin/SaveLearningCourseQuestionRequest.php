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
            'question_type' => $current->question_type,
        ] : []);

        return [
            'section_title' => ['required', 'string', 'max:200', Rule::in($sections)],
            'topic_title' => ['required', 'string', 'max:200', Rule::in($topics)],
            'lesson_uid' => ['nullable', 'uuid'],
            ...self::contentRules($choices),
            'is_published' => ['required', 'boolean'],
        ];
    }
    public function withValidator($validator): void
    {
        $validator->after(function ($validator): void {
            if ($validator->errors()->isNotEmpty()) return;
            foreach (\App\Services\Learning\QuestionAnswers::errors($this->all()) as $field => $message) $validator->errors()->add($field, $message);
        });
    }

    public static function contentRules(array $choices): array
    {
        return [
            'kind' => ['required', Rule::in(array_intersect($choices['course_question_kind'], ['question', 'scenario']))],
            'difficulty' => ['required', Rule::in(array_intersect($choices['course_question_difficulty'], ['Easy', 'Moderate', 'Hard']))],
            'scenario_text' => ['nullable', 'string', 'max:10000'],
            'scenario_video_url' => ['nullable', 'url:https', 'max:2000'],
            'prompt' => ['required', 'string', 'max:10000'],
            'question_type' => [in_array('single_choice', $choices['question_type'] ?? [], true) ? 'sometimes' : 'required', Rule::in($choices['question_type'] ?? [])],
            'options' => ['sometimes', 'array:A,B,C,D'],
            'options.A' => ['nullable', 'string', 'max:10000'],
            'options.B' => ['nullable', 'string', 'max:10000'],
            'options.C' => ['nullable', 'string', 'max:10000'],
            'options.D' => ['nullable', 'string', 'max:10000'],
            'correct_option' => ['required', 'string', 'max:10000'],
            'explanation' => ['nullable', 'string', 'max:10000'],
            'incorrect_feedback' => ['nullable', 'string', 'max:10000'],
            'option_explanations' => ['nullable', 'array:A,B,C,D'],
            ...array_fill_keys(['option_explanations.A', 'option_explanations.B', 'option_explanations.C', 'option_explanations.D'], ['nullable', 'string', 'max:10000']),
            'revisit_section_order' => ['nullable', 'integer', 'between:1,40'],
        ];
    }
}
