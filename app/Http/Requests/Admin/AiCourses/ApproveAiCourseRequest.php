<?php

namespace App\Http\Requests\Admin\AiCourses;

final class ApproveAiCourseRequest extends AiCourseFormRequest
{
    /** @return array<string, mixed> */
    public function rules(): array
    {
        return ['confirm_facts' => ['accepted'], 'confirm_learner' => ['accepted'], 'cover_version' => ['nullable', 'string', 'size:64']];
    }

    protected function message(string $field): array
    {
        return ['approve', 'Confirm both review checks before approving this course.'];
    }
}
