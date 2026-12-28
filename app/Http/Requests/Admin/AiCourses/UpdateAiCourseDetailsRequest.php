<?php

namespace App\Http\Requests\Admin\AiCourses;

use App\Domain\Learning\AiCourses\CourseDetails;

/** Course page text shown in the course library: every field is optional and within the library limits. */
final class UpdateAiCourseDetailsRequest extends AiCourseFormRequest
{
    /** @return array<string, mixed> */
    public function rules(): array
    {
        return [
            'overview' => ['present', 'nullable', 'string', 'max:10000'],
            'note' => ['present', 'nullable', 'string', 'max:10000'],
            'tags' => ['present', 'array', 'list', 'max:'.CourseDetails::MAX_TAGS],
            'tags.*' => ['required', 'string', 'max:'.CourseDetails::TAG_LENGTH],
            'faq' => ['present', 'array', 'list', 'max:'.CourseDetails::MAX_FAQ],
            'faq.*' => ['array:question,answer'],
            'faq.*.question' => ['required', 'string', 'max:10000'],
            'faq.*.answer' => ['required', 'string', 'max:10000'],
            'modules' => ['present', 'array', 'list', 'max:40'],
            'modules.*' => ['array:module,summary'],
            'modules.*.module' => ['required', 'string', 'max:255'],
            'modules.*.summary' => ['nullable', 'string', 'max:10000'],
        ];
    }

    protected function message(string $field): array
    {
        return match (true) {
            str_starts_with($field, 'tags') => ['tags', 'Use up to 12 tags of 80 characters each.'],
            str_starts_with($field, 'faq') => ['faq', 'Every question needs an answer, up to 20 in total.'],
            default => ['details', 'Shorten the course page text to 10,000 characters per field.'],
        };
    }
}
