<?php

namespace App\Http\Requests\Admin\AiCourses;

use App\Domain\Learning\AiCourses\AiCourseOptions;
use Illuminate\Validation\Rule;

final class UpdateAiCourseBriefRequest extends AiCourseFormRequest
{
    /** @return array<string, mixed> */
    public function rules(): array
    {
        return [
            'title' => ['required', 'string'],
            'topic' => ['required', 'string'],
            'tier' => ['required', Rule::in(AiCourseOptions::TIERS)],
            'level' => ['required', Rule::in(AiCourseOptions::LEVELS)],
            'audience' => ['required', 'string'],
            'blurb' => ['required', 'string'],
        ];
    }

    protected function message(string $field): array
    {
        return ['brief', 'Complete the required course fields.'];
    }
}
