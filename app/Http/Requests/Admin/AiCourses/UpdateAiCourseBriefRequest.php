<?php

namespace App\Http\Requests\Admin\AiCourses;

use App\Domain\Learning\AiCourses\AiCourseOptions;
use App\Domain\Learning\AiCourses\CourseDetails;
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
            'tags' => ['sometimes', 'array', 'list', 'max:'.CourseDetails::MAX_TAGS],
            'tags.*' => ['required', 'string', 'max:'.CourseDetails::TAG_LENGTH],
        ];
    }

    protected function message(string $field): array
    {
        return str_starts_with($field, 'tags') ? ['tags', 'Use up to 12 tags of 80 characters each.'] : ['brief', 'Complete the required course fields.'];
    }
}
