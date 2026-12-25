<?php

namespace App\Http\Requests\Admin\AiCourses;

final class SaveAiCourseLessonRequest extends AiCourseFormRequest
{
    /** @return array<string, mixed> */
    public function rules(): array
    {
        return [
            'title' => ['required', 'string'],
            'module' => ['required', 'string'],
            'outcome' => ['required', 'string'],
            'minutes' => ['required', 'integer', 'between:1,120'],
        ];
    }

    protected function message(string $field): array
    {
        return ['outline', 'Enter a title, outcome and 1 to 120 minutes.'];
    }
}
