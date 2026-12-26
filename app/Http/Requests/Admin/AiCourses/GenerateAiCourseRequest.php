<?php

namespace App\Http\Requests\Admin\AiCourses;

final class GenerateAiCourseRequest extends AiCourseFormRequest
{
    /** @return array<string, mixed> */
    public function rules(): array
    {
        return ['retry' => ['sometimes', 'boolean'], 'lesson' => ['nullable', 'integer', 'min:1']];
    }

    protected function message(string $field): array
    {
        return ['draft', 'Choose a valid generation request.'];
    }
}
