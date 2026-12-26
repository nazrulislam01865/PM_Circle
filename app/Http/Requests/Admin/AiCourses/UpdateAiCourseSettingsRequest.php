<?php

namespace App\Http\Requests\Admin\AiCourses;

final class UpdateAiCourseSettingsRequest extends AiCourseFormRequest
{
    /** @return array<string, mixed> */
    public function rules(): array
    {
        return [
            'max_lessons' => ['required', 'integer', 'between:2,20'],
            'max_tokens' => ['required', 'integer', 'between:1000,60000'],
            'retries' => ['required', 'integer', 'between:0,2'],
        ];
    }

    protected function message(string $field): array
    {
        return ['settings', 'Choose valid generation limits.'];
    }
}
