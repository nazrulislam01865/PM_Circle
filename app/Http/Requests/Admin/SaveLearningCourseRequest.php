<?php

namespace App\Http\Requests\Admin;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;
use Illuminate\Validation\Validator;
use App\Models\LearningCourse;
use App\Support\Admin\CourseMasterData;

final class SaveLearningCourseRequest extends FormRequest
{
    public function authorize(): bool
    {
        return (bool) $this->user()?->is_admin;
    }

    protected function prepareForValidation(): void
    {
        if (! $this->has('course_payload')) {
            return;
        }
        $payload = $this->input('course_payload');
        if (! is_string($payload) || strlen($payload) > 12000000) {
            throw \Illuminate\Validation\ValidationException::withMessages(['course_payload' => 'Course content exceeds the allowed size.']);
        }
        try {
            $decoded = json_decode($payload, true, 64, JSON_THROW_ON_ERROR);
        } catch (\JsonException) {
            throw \Illuminate\Validation\ValidationException::withMessages(['course_payload' => 'Invalid course data.']);
        }
        if (! is_array($decoded) || array_is_list($decoded)) {
            throw \Illuminate\Validation\ValidationException::withMessages(['course_payload' => 'Invalid course data.']);
        }
        // Nested lecture and curriculum fields are JSON to avoid PHP max_input_vars truncation.
        $this->merge(array_intersect_key($decoded, array_flip([
            'title', 'summary', 'overview', 'category', 'level', 'minutes', 'access_tier', 'is_published', 'certificate_enabled', 'sort_order', 'presentation', 'objectives', 'outline', 'lessons', 'practice_enabled', 'practice_question_count', 'practice_duration_minutes',
        ])));
    }

    public function withValidator($validator): void
    {
        self::validateRelationships($validator, $this->all());
    }

    public static function validateRelationships(Validator $validator, array $data): void
    {
        $validator->after(function (Validator $validator) use ($data): void {
            if ($validator->errors()->isNotEmpty()) {
                return;
            }
            $outline = collect($data['outline'] ?? [])->keyBy('title');
            foreach ($data['outline'] ?? [] as $index => $section) {
                if (count(array_unique(array_map(fn ($topic) => mb_strtolower(trim($topic)), $section['topics']))) !== count($section['topics'])) {
                    $validator->errors()->add("outline.{$index}.topics", 'Each topic in a section must have a unique name.');
                }
            }
            $count = 0;
            foreach ($data['lessons'] ?? [] as $index => $lesson) {
                $section = $lesson['section_title'] ?? null;
                $topic = $lesson['topic_title'] ?? null;
                if (isset($lesson['reading_sections']) && \App\Services\Learning\CourseWorkbookMapper::readingBody($lesson['reading_sections']) !== $lesson['body']) {
                    $validator->errors()->add("lessons.{$index}.body", 'Reading sections must match the combined study material.');
                }
                $questions = $lesson['knowledge_checks'] ?? [];
                $links = $lesson['reference_links'] ?? [];
                $count += count($questions) + count($links);
                if (($section || $topic || $questions || $links) && (! $section || ! $topic || ! in_array($topic, $outline->get($section)['topics'] ?? [], true))) {
                    $validator->errors()->add("lessons.{$index}.topic_title", 'Select a topic from the selected curriculum section before adding questions or reference links.');
                }
                foreach ($questions as $qi => $question) {
                    if (isset($question['revisit_section_order']) && $question['revisit_section_order'] > count($lesson['reading_sections'] ?? [])) {
                        $validator->errors()->add("lessons.{$index}.knowledge_checks.{$qi}.revisit_section_order", 'Choose an existing reading section.');
                    }
                    $options = array_map(fn ($option) => mb_strtolower(trim($option)), $question['options']);
                    if (count(array_unique($options)) !== 4) {
                        $validator->errors()->add("lessons.{$index}.knowledge_checks.{$qi}.options", 'Enter four different answer options.');
                    }
                }
            }
            if ($count > 500) {
                $validator->errors()->add('lessons', 'Add at most 500 knowledge checks and reference links in one save.');
            }
        });
    }

    public function rules(): array
    {
        $course = $this->route('course');
        $bulk = $this->routeIs('admin.learning-courses.import.save-review');
        $publishingDraft = $course && ! $course->is_published && ($this->boolean('is_published') || ($bulk && $this->boolean('finalize')));
        $choices = ($bulk || $publishingDraft) && $course ? CourseMasterData::values(['course_level' => $course->level]) : null;
        $rules = self::courseRules($course, $choices);
        if ($bulk && ! $this->boolean('finalize')) {
            $rules['category'][0] = 'nullable';
            $rules['access_tier'][0] = 'nullable';
        } elseif (! $bulk && $course && ! $course->is_published && ! $this->boolean('is_published') && ($course->category === null || $course->access_tier === null)) {
            $rules['category'][0] = 'nullable';
            $rules['access_tier'][0] = 'nullable';
        }
        return $rules;
    }

    public static function courseRules(?LearningCourse $course = null, ?array $choices = null): array
    {
        $choices ??= CourseMasterData::values($course ? [
            'course_category' => $course->category,
            'course_level' => $course->level,
            'course_access' => $course->access_tier,
        ] : []);

        return [
            'title' => ['required', 'string', 'max:180'],
            'summary' => ['required', 'string', 'max:500'],
            'overview' => ['required', 'string', 'max:10000'],
            'category' => ['required', 'string', 'max:100', Rule::in($choices['course_category'])],
            'level' => ['required', 'string', 'max:20', Rule::in($choices['course_level'])],
            'minutes' => ['required', 'integer', 'between:1,100000'],
            'access_tier' => ['required', Rule::in(array_intersect($choices['course_access'], ['free', 'paid', 'pro']))],
            'is_published' => ['required', 'boolean'],
            'certificate_enabled' => ['sometimes', 'required', 'boolean'],
            'sort_order' => ['sometimes', 'integer', 'between:0,100000'],
            'practice_enabled' => ['sometimes', 'boolean'],
            'practice_question_count' => ['sometimes', 'integer', 'between:1,100'],
            'practice_duration_minutes' => ['sometimes', 'integer', 'between:1,240'],
            'presentation' => ['sometimes', 'array:type,tags,provider_name,provider_description,faq,practice_examples,audience,language,source_attribution,course_note'],
            'presentation.type' => ['required_with:presentation', 'in:Professional development,Certification preparation'],
            'presentation.audience' => ['nullable', 'string', 'max:1000'],
            'presentation.language' => ['nullable', 'string', 'max:50'],
            'presentation.source_attribution' => ['nullable', 'string', 'max:3000'],
            'presentation.course_note' => ['nullable', 'string', 'max:3000'],
            'presentation.tags' => ['sometimes', 'array', 'list', 'max:12'],
            'presentation.tags.*' => ['required', 'string', 'max:80', 'distinct:ignore_case'],
            'presentation.provider_name' => ['required_with:presentation', 'string', 'max:120'],
            'presentation.provider_description' => ['required_with:presentation', 'string', 'max:1000'],
            'presentation.faq' => ['sometimes', 'array', 'list', 'max:20'],
            'presentation.faq.*' => ['array:question,answer'],
            'presentation.faq.*.question' => ['required', 'string', 'max:200'],
            'presentation.faq.*.answer' => ['required', 'string', 'max:2000'],
            'presentation.practice_examples' => ['sometimes', 'array', 'list', 'max:10'],
            'presentation.practice_examples.*' => ['array:question,answer'],
            'presentation.practice_examples.*.question' => ['required', 'string', 'max:500'],
            'presentation.practice_examples.*.answer' => ['required', 'string', 'max:3000'],
            'objectives' => ['required', 'array', 'list', 'min:1', 'max:30'],
            'objectives.*' => ['required', 'string', 'max:300'],
            'outline' => ['required', 'array', 'list', 'min:1', 'max:40'],
            'outline.*' => ['array:title,topics,summary'],
            'outline.*.title' => ['required', 'string', 'max:200', 'distinct:ignore_case'],
            'outline.*.summary' => ['nullable', 'string', 'max:2000'],
            'outline.*.topics' => ['required', 'array', 'list', 'min:1', 'max:40'],
            'outline.*.topics.*' => ['required', 'string', 'max:200'],
            'lessons' => ['required', 'array', 'list', 'min:1', 'max:100'],
            'lessons.*' => ['array:uid,section_title,topic_title,title,body,video_url,takeaway,when_to_apply,example,application,references,faq,cue_cards,learning_outcome,reading_heading,read_minutes,video_seconds,transcript,knowledge_checks,reference_links,reading_sections'],
            'lessons.*.uid' => ['nullable', 'uuid', 'distinct'],
            'lessons.*.section_title' => ['nullable', 'string', 'max:200'],
            'lessons.*.topic_title' => ['nullable', 'string', 'max:200'],
            'lessons.*.title' => ['required', 'string', 'max:200'],
            'lessons.*.body' => ['required', 'string', 'max:20000'],
            'lessons.*.reading_sections' => ['sometimes', 'array', 'list', 'min:1', 'max:40'],
            'lessons.*.reading_sections.*' => ['array:heading,body'],
            'lessons.*.reading_sections.*.heading' => ['required', 'string', 'max:200'],
            'lessons.*.reading_sections.*.body' => ['required', 'string', 'max:20000'],
            'lessons.*.video_url' => ['nullable', 'string', 'max:2000', function ($attribute, $value, $fail) use ($course): void {
                // Only the bundled, non-sensitive preview clip is permitted as a relative URL.
                if (app()->environment(['local', 'testing']) && $course?->slug === 'workspace-demo-project-foundations' && $value === '/demo/learning/delivery-approaches.mp4') {
                    return;
                }
                if (\Illuminate\Support\Facades\Validator::make(['video' => $value], ['video' => 'url:https'])->fails()) {
                    $fail('Enter a valid HTTPS video URL.');
                }
            }],
            'lessons.*.takeaway' => ['nullable', 'string', 'max:5000'],
            'lessons.*.when_to_apply' => ['nullable', 'string', 'max:5000'],
            'lessons.*.example' => ['nullable', 'string', 'max:5000'],
            'lessons.*.application' => ['nullable', 'string', 'max:5000'],
            'lessons.*.faq' => ['sometimes', 'array', 'list', 'max:20'],
            'lessons.*.faq.*' => ['array:question,answer'],
            'lessons.*.faq.*.question' => ['required', 'string', 'max:300'],
            'lessons.*.faq.*.answer' => ['required', 'string', 'max:3000'],
            'lessons.*.learning_outcome' => ['nullable', 'string', 'max:1000'],
            'lessons.*.reading_heading' => ['nullable', 'string', 'max:200'],
            'lessons.*.read_minutes' => ['nullable', 'integer', 'between:1,600'],
            'lessons.*.video_seconds' => ['nullable', 'integer', 'between:1,86400'],
            'lessons.*.transcript' => ['nullable', 'string', 'max:20000'],
            'lessons.*.cue_cards' => ['sometimes', 'array', 'list', 'max:60'],
            'lessons.*.cue_cards.*' => ['array:question,answer'],
            'lessons.*.cue_cards.*.question' => ['required', 'string', 'max:300'],
            'lessons.*.cue_cards.*.answer' => ['required', 'string', 'max:3000'],
            'lessons.*.references' => ['nullable', 'string', 'max:5000'],
            'lessons.*.knowledge_checks' => ['sometimes', 'array', 'list', 'max:50'],
            'lessons.*.knowledge_checks.*' => ['array:kind,difficulty,prompt,options,correct_option,explanation,scenario_text,scenario_video_url,incorrect_feedback,revisit_section_order'],
            ...collect(SaveLearningCourseQuestionRequest::contentRules($choices))->mapWithKeys(fn ($rules, $field) => ['lessons.*.knowledge_checks.*.'.$field => $rules])->all(),
            'lessons.*.knowledge_checks.*.explanation' => ['required', 'string', 'max:20000'],
            'lessons.*.reference_links' => ['sometimes', 'array', 'list', 'max:30', function ($attribute, $value, $fail) use ($choices): void {
                if ($value && ! in_array('link', $choices['course_resource_kind'] ?? [], true)) {
                    $fail('Reference links are disabled in course master data.');
                }
            }],
            'lessons.*.reference_links.*' => ['array:title,url,description'],
            'lessons.*.reference_links.*.title' => ['required', 'string', 'max:200'],
            'lessons.*.reference_links.*.url' => ['required', 'url:https', 'max:2000'],
            'lessons.*.reference_links.*.description' => ['nullable', 'string', 'max:2000'],
            'cover_image' => ['nullable', 'image', 'mimes:jpg,jpeg,png,webp', 'max:3072'],
        ];
    }
}
