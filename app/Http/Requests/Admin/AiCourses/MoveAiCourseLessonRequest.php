<?php

namespace App\Http\Requests\Admin\AiCourses;

final class MoveAiCourseLessonRequest extends AiCourseFormRequest
{
    /** @return array<string, mixed> */
    public function rules(): array
    {
        return ['direction' => ['required', 'in:up,down']];
    }

    protected function message(string $field): array
    {
        return ['outline', 'Choose whether to move the lesson up or down.'];
    }
}
