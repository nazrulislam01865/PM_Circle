<?php

namespace App\Http\Requests\Admin\AiCourses;

use App\Domain\Learning\AiCourses\AiCourseOptions;
use App\Domain\Learning\AiCourses\CourseCoverPrompt;
use App\Domain\Learning\AiCourses\CourseDetails;
use App\Models\AiCourseSettings;
use Closure;
use Illuminate\Validation\Rule;

final class StoreAiCourseRequest extends AiCourseFormRequest
{
    /** @return array<string, mixed> */
    public function rules(): array
    {
        $max = AiCourseSettings::current()->max_lessons;

        return [
            'title' => ['required', 'string'],
            'topic' => ['required', 'string'],
            'audience' => ['required', 'string'],
            'level' => ['required', Rule::in(AiCourseOptions::LEVELS)],
            'tier' => ['required', Rule::in(AiCourseOptions::TIERS)],
            'language' => ['required', Rule::in(AiCourseOptions::LANGUAGES)],
            'blurb' => ['required', 'string'],
            'mode' => ['required', Rule::in(['ai', 'manual'])],
            'tone' => ['required', Rule::in(AiCourseOptions::TONES)],
            'visual' => ['required', Rule::in(AiCourseOptions::VISUALS)],
            'prerequisites' => ['nullable', 'string'],
            'context' => ['nullable', 'string'],
            'constraints' => ['nullable', 'string'],
            // No length or line-count limit: outcomes and references can be as long as the author needs.
            'goals' => ['required', 'string', function (string $attribute, mixed $value, Closure $fail): void {
                if (AiCourseOptions::lines((string) $value) === []) {
                    $fail('goals');
                }
            }],
            'references' => ['nullable', 'string'],
            'tags' => ['sometimes', 'array', 'list', 'max:'.CourseDetails::MAX_TAGS],
            'tags.*' => ['required', 'string', 'max:'.CourseDetails::TAG_LENGTH],
            'cover_auto' => ['sometimes', 'boolean'],
            'cover_prompt' => ['nullable', 'string', 'max:'.CourseCoverPrompt::DIRECTION_LENGTH],
            'count' => ['exclude_unless:mode,ai', 'required', 'integer', 'between:1,'.$max],
            'minutes' => ['exclude_unless:mode,ai', 'required', 'integer', 'between:1,120'],
            'lessons' => ['exclude_unless:mode,manual', 'required', 'array', 'list', 'min:1', 'max:'.$max],
            'lessons.*' => ['array:title,module,outcome,minutes'],
            'lessons.*.title' => ['required', 'string'],
            'lessons.*.module' => ['nullable', 'string'],
            'lessons.*.outcome' => ['required', 'string'],
            'lessons.*.minutes' => ['required', 'integer', 'between:1,120'],
        ];
    }

    protected function message(string $field): array
    {
        return match (true) {
            $field === 'goals' => ['goals', 'Enter at least one learning outcome, one per line.'],
            str_starts_with($field, 'tags') => ['tags', 'Use up to 12 tags of 80 characters each.'],
            $field === 'cover_prompt' => ['cover_prompt', 'Keep the cover description within 4,000 characters.'],
            in_array($field, ['count', 'minutes', 'lessons'], true) => ['count', 'Stay within the lesson limit and set 1–120 minutes per lesson.'],
            str_starts_with($field, 'lessons.') => ['lessons', 'Every manual lesson needs a title, outcome and duration.'],
            default => ['course', 'Complete the course information and select a valid planning mode.'],
        };
    }
}
