<?php

namespace App\Http\Requests\Admin\AiCourses;

final class ApproveAiCourseRequest extends AiCourseFormRequest
{
    /** @return array<string, mixed> */
    public function rules(): array
    {
        return ['confirm_facts' => ['accepted'], 'confirm_learner' => ['accepted']];
    }

    protected function message(string $field): array
    {
        return ['approve', 'Confirm both review checks before approving this course.'];
    }
}
