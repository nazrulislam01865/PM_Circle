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
        return (bool) $this->user()?->is_admin && (! $this->boolean('is_published') || \App\Support\Admin\StaffAccess::allows($this->user(), 'courses.publish'));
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
            'title', 'summary', 'overview', 'category', 'level', 'minutes', 'access_tier', 'is_published', 'certificate_enabled', 'sort_order', 'presentation', 'objectives', 'outline', 'lessons', 'practice_enabled', 'practice_question_count', 'practice_duration_minutes', 'lesson_image_indices',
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
            foreach ($data['presentation']['practice_examples'] ?? [] as $index => $example) {
                foreach (\App\Services\Learning\PublicPracticeExamples::errors($example) as $field => $message) {
                    $validator->errors()->add("presentation.practice_examples.{$index}.{$field}", $message);
                }
            }
            $outline = collect($data['outline'] ?? [])->keyBy('title');
            foreach ($data['outline'] ?? [] as $index => $section) {
                if (count(array_unique(array_map(fn ($topic) => mb_strtolower(trim($topic)), $section['topics']))) !== count($section['topics'])) {
                    $validator->errors()->add("outline.{$index}.topics", 'Each topic in a section must have a unique name.');
                }
            }
            // Module IDs and lesson IDs are workbook identities. Existing UUIDs remain the attachment keys.
            $modules = collect($data['outline'] ?? [])->keyBy('module_id');
            $hierarchy = collect($data['outline'] ?? [])->contains(fn ($module) => isset($module['module_id'])) || collect($data['lessons'] ?? [])->contains(fn ($lesson) => isset($lesson['module_id']) || isset($lesson['lesson_id']));
            if ($hierarchy) {
                $expected = [];
                foreach ($data['outline'] as $index => $module) {
                    if (empty($module['module_id'])) {
                        $validator->errors()->add("outline.{$index}.module_id", 'Every module needs a unique ID.');
                        continue;
                    }
                    $children = array_values(array_filter($data['lessons'], fn ($lesson) => ($lesson['module_id'] ?? null) === $module['module_id']));
                    if (! $children || array_column($children, 'title') !== $module['topics']) {
                        $validator->errors()->add("outline.{$index}.topics", 'Each module must contain its ordered lessons.');
                    }
                    foreach ($children as $child) $expected[] = $child['lesson_id'] ?? null;
                }
                if (count($expected) !== count($data['lessons']) || $expected !== array_column($data['lessons'], 'lesson_id')) {
                    $validator->errors()->add('lessons', 'Lessons must follow the module order and have unique IDs.');
                }
            }
            foreach ($data['lesson_image_indices'] ?? [] as $index) {
                if (! isset($data['lesson_images'][$index])) $validator->errors()->add("lesson_images.{$index}", 'The selected image did not arrive. Please retry with fewer or smaller uploads.');
            }
            foreach (array_keys($data['lesson_images'] ?? []) as $index) {
                if (! is_int($index) || ! isset($data['lessons'][$index])) {
                    $validator->errors()->add('lesson_images', 'An uploaded image must belong to a lesson.');
                }
            }
            $count = 0;
            foreach ($data['lessons'] ?? [] as $index => $lesson) {
                $section = $lesson['section_title'] ?? null;
                $topic = $lesson['topic_title'] ?? null;
                if (! isset($lesson['reading_sections']) && is_string($lesson['body'] ?? null) && mb_strlen($lesson['body']) > 10000) {
                    $validator->errors()->add("lessons.{$index}.body", 'Reading content must not exceed 10,000 characters per section.');
                }
                if (isset($lesson['reading_sections']) && \App\Services\Learning\CourseWorkbookMapper::readingBody($lesson['reading_sections']) !== $lesson['body']) {
                    $validator->errors()->add("lessons.{$index}.body", 'Reading sections must match the combined study material.');
                }
                if ($hierarchy) {
                    $module = $modules->get($lesson['module_id'] ?? '');
                    if (empty($lesson['lesson_id']) || ! $module || $section !== $module['title'] || $topic !== $lesson['title']) {
                        $validator->errors()->add("lessons.{$index}.module_id", 'Assign this lesson to an existing module.');
                    }
                }
                $type = $lesson['lesson_type'] ?? null;
                if (($type && $type !== 'reading' && empty($lesson['video_url'])) || ($type === 'reading' && ! empty($lesson['video_url']))) {
                    $validator->errors()->add("lessons.{$index}.video_url", 'Choose a lesson type that matches its video URL.');
                }
                if ($type && empty($lesson['video_url']) && (! empty($lesson['video_seconds']) || ! empty($lesson['transcript']))) {
                    $validator->errors()->add("lessons.{$index}.video_url", 'Video duration and transcript require a video URL.');
                }
                if (isset($lesson['reference_citations'])) {
                    $text = implode("\n", array_map(fn ($row) => $row['source_title'].(($row['source_locator'] ?? '') !== '' ? ' — '.$row['source_locator'] : ''), $lesson['reference_citations']));
                    if ($text !== ($lesson['references'] ?? '')) $validator->errors()->add("lessons.{$index}.references", 'Reference citations must match the combined reference text.');
                }
                if (isset($lesson['takeaway_order']) && count(array_unique($lesson['takeaway_order'])) !== count($lesson['takeaway_order'])) $validator->errors()->add("lessons.{$index}.takeaway_order", 'Each takeaway category can appear only once.');
                $questions = $lesson['knowledge_checks'] ?? [];
                $links = [...($lesson['reference_links'] ?? []), ...($lesson['resource_links'] ?? [])];
                $count += count($questions) + count($links);
                if (($section || $topic || $questions || $links) && (! $section || ! $topic || ! in_array($topic, $outline->get($section)['topics'] ?? [], true))) {
                    $validator->errors()->add("lessons.{$index}.topic_title", $hierarchy ? 'Select an existing module and enter a lesson title before adding questions or references.' : 'Select a topic from the selected curriculum section before adding questions or reference links.');
                }
                foreach ($questions as $qi => $question) {
                    foreach (\App\Services\Learning\QuestionAnswers::errors($question) as $field => $message) {
                        $validator->errors()->add("lessons.{$index}.knowledge_checks.{$qi}.{$field}", $message);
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

        $historicTypes = [];
        foreach ($course?->lessons ?? [] as $lesson) {
            if (! empty($lesson['uid'])) $historicTypes[$lesson['uid']] = CourseMasterData::historicalTakeawayTypes($lesson);
        }
        $activeTakeawayTypes = $choices['course_takeaway_type'] ?? [];
        $historicExampleTypes = [];
        foreach ($course?->presentationData()['practice_examples'] ?? [] as $example) {
            if (is_string($example['id'] ?? null) && is_string($example['question_type'] ?? null)) {
                $historicExampleTypes[$example['id']] = $example['question_type'];
            }
        }

        return [
            'title' => ['required', 'string', 'max:180'],
            'summary' => ['required', 'string', 'max:5000'],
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
            'presentation' => ['sometimes', 'array:source_course_id,type,tags,provider_name,provider_description,faq,practice_examples,audience,language,source_attribution,course_note'],
            'presentation.source_course_id' => ['nullable', 'string', 'max:100'],
            'presentation.type' => ['required_with:presentation', 'in:Professional development,Certification preparation'],
            'presentation.audience' => ['nullable', 'string', 'max:10000'],
            'presentation.language' => ['nullable', 'string', 'max:50'],
            'presentation.source_attribution' => ['nullable', 'string', 'max:10000'],
            'presentation.course_note' => ['nullable', 'string', 'max:10000'],
            'presentation.tags' => ['sometimes', 'array', 'list', 'max:12'],
            'presentation.tags.*' => ['required', 'string', 'max:80', 'distinct:ignore_case'],
            'presentation.provider_name' => ['required_with:presentation', 'string', 'max:120'],
            'presentation.provider_description' => ['required_with:presentation', 'string', 'max:10000'],
            'presentation.faq' => ['sometimes', 'array', 'list', 'max:20'],
            'presentation.faq.*' => ['array:question,answer'],
            'presentation.faq.*.question' => ['required', 'string', 'max:10000'],
            'presentation.faq.*.answer' => ['required', 'string', 'max:10000'],
            'presentation.practice_examples' => ['sometimes', 'array', 'list', 'max:10'],
            'presentation.practice_examples.*' => ['array:id,question,answer,kind,difficulty,question_type,options,correct_option,option_explanations,explanation,incorrect_feedback,scenario_text,scenario_video_url'],
            'presentation.practice_examples.*.id' => ['nullable', 'uuid'],
            'presentation.practice_examples.*.question' => ['required', 'string', 'max:10000'],
            'presentation.practice_examples.*.answer' => ['nullable', 'string', 'max:10000'],
            'presentation.practice_examples.*.kind' => ['nullable', Rule::in(['question', 'scenario'])],
            'presentation.practice_examples.*.difficulty' => ['nullable', Rule::in(['Easy', 'Moderate', 'Hard'])],
            'presentation.practice_examples.*.question_type' => ['nullable', new \App\Rules\ActivePublicQuestionType($choices['question_type'] ?? [], $historicExampleTypes)],
            'presentation.practice_examples.*.options' => ['nullable', 'array:A,B,C,D'],
            'presentation.practice_examples.*.options.*' => ['nullable', 'string', 'max:10000'],
            'presentation.practice_examples.*.correct_option' => ['nullable', 'string', 'max:10000'],
            'presentation.practice_examples.*.option_explanations' => ['nullable', 'array:A,B,C,D'],
            'presentation.practice_examples.*.option_explanations.*' => ['nullable', 'string', 'max:10000'],
            'presentation.practice_examples.*.explanation' => ['nullable', 'string', 'max:10000'],
            'presentation.practice_examples.*.incorrect_feedback' => ['nullable', 'string', 'max:10000'],
            'presentation.practice_examples.*.scenario_text' => ['nullable', 'string', 'max:10000'],
            'presentation.practice_examples.*.scenario_video_url' => ['nullable', 'string', 'max:2000', 'url:https'],
            'objectives' => ['required', 'array', 'list', 'min:1', 'max:30'],
            'objectives.*' => ['required', 'string', 'max:300'],
            'outline' => ['required', 'array', 'list', 'min:1', 'max:40'],
            'outline.*' => ['array:module_id,title,topics,summary'],
            'outline.*.module_id' => ['sometimes', 'required', 'string', 'max:100', 'distinct'],
            'outline.*.title' => ['required', 'string', 'max:200', 'distinct:ignore_case'],
            'outline.*.summary' => ['nullable', 'string', 'max:10000'],
            'outline.*.topics' => ['required', 'array', 'list', 'min:1', 'max:40'],
            'outline.*.topics.*' => ['required', 'string', 'max:200'],
            'lessons' => ['required', 'array', 'list', 'min:1', 'max:100'],
            'lessons.*' => ['array:uid,lesson_id,module_id,lesson_type,practice_scenario,reference_citations,takeaway_order,takeaway_rows,section_title,topic_title,title,body,video_url,takeaway,when_to_apply,example,application,references,faq,cue_cards,glossary,learning_outcome,reading_heading,read_minutes,video_seconds,transcript,knowledge_checks,reference_links,resource_links,reading_sections,reading_formatted,image_path,image_url'],
            'lessons.*.lesson_id' => ['sometimes', 'required', 'string', 'max:100', 'distinct'],
            'lessons.*.module_id' => ['sometimes', 'required', 'string', 'max:100'],
            'lessons.*.lesson_type' => ['sometimes', 'required', Rule::in(['reading', 'video', 'mixed'])],
            'lessons.*.practice_scenario' => ['sometimes', 'nullable', 'array:question,answer', 'required_array_keys:question,answer'],
            'lessons.*.practice_scenario.question' => ['required_with:lessons.*.practice_scenario', 'string', 'max:6000'],
            'lessons.*.practice_scenario.answer' => ['required_with:lessons.*.practice_scenario', 'string', 'max:6000'],
            'lessons.*.reference_citations' => ['sometimes', 'array', 'list', 'max:30'],
            'lessons.*.reference_citations.*' => ['array:source_title,source_locator'],
            'lessons.*.reference_citations.*.source_title' => ['required', 'string', 'max:200'],
            'lessons.*.reference_citations.*.source_locator' => ['nullable', 'string', 'max:2000'],
            'lessons.*.uid' => ['nullable', 'uuid', 'distinct'],
            'lessons.*.section_title' => ['nullable', 'string', 'max:200'],
            'lessons.*.topic_title' => ['nullable', 'string', 'max:200'],
            'lessons.*.title' => ['required', 'string', 'max:200'],
            'lessons.*.reading_formatted' => ['sometimes', 'boolean'],
            'lessons.*.image_url' => ['nullable', 'string', 'max:2000', 'url:https'],
            'lessons.*.image_path' => ['nullable', 'string', 'max:255', 'regex:/^learning\/lesson-images\/[A-Za-z0-9]+\.(?:jpg|jpeg|png|webp)$/i'],
            'lessons.*.body' => ['required', 'string', 'max:408120'],
            'lessons.*.reading_sections' => ['sometimes', 'array', 'list', 'min:1', 'max:40'],
            'lessons.*.reading_sections.*' => ['array:heading,body'],
            'lessons.*.reading_sections.*.heading' => ['required', 'string', 'max:200'],
            'lessons.*.reading_sections.*.body' => ['required', 'string', 'max:10000'],
            'lessons.*.video_url' => ['nullable', 'string', 'max:2000', function ($attribute, $value, $fail) use ($course): void {
                // Only the bundled, non-sensitive preview clip is permitted as a relative URL.
                if (app()->environment(['local', 'testing']) && $course?->slug === 'workspace-demo-project-foundations' && $value === '/demo/learning/delivery-approaches.mp4') {
                    return;
                }
                if (\Illuminate\Support\Facades\Validator::make(['video' => $value], ['video' => 'url:https'])->fails()) {
                    $fail('Enter a valid HTTPS video URL.');
                }
            }],
            'lessons.*.takeaway_rows' => ['sometimes', 'array', 'list', 'max:40'],
            'lessons.*.takeaway_rows.*' => ['required', 'array:type,topic,remember'],
            'lessons.*.takeaway_rows.*.type' => ['required', 'string', 'max:60', new \App\Rules\ActiveTakeawayType($activeTakeawayTypes, $historicTypes)],
            'lessons.*.takeaway_rows.*.topic' => ['nullable', 'string', 'max:10000'],
            'lessons.*.takeaway_rows.*.remember' => ['required', 'string', 'max:10000'],
            'lessons.*.takeaway_order' => ['sometimes', 'array', 'list', 'max:3'],
            'lessons.*.takeaway_order.*' => ['required', Rule::in(['takeaway', 'example', 'application'])],
            'lessons.*.takeaway' => ['nullable', 'string', 'max:10000'],
            'lessons.*.when_to_apply' => ['nullable', 'string', 'max:10000'],
            'lessons.*.example' => ['nullable', 'string', 'max:10000'],
            'lessons.*.application' => ['nullable', 'string', 'max:10000'],
            'lessons.*.faq' => ['sometimes', 'array', 'list', 'max:20'],
            'lessons.*.faq.*' => ['array:question,answer'],
            'lessons.*.faq.*.question' => ['required', 'string', 'max:10000'],
            'lessons.*.faq.*.answer' => ['required', 'string', 'max:10000'],
            'lessons.*.learning_outcome' => ['nullable', 'string', 'max:10000'],
            'lessons.*.reading_heading' => ['nullable', 'string', 'max:200'],
            'lessons.*.read_minutes' => ['nullable', 'integer', 'between:1,600'],
            'lessons.*.video_seconds' => ['nullable', 'integer', 'between:1,86400'],
            'lessons.*.transcript' => ['nullable', 'string', 'max:10000'],
            'lessons.*.cue_cards' => ['sometimes', 'array', 'list', 'max:60'],
            'lessons.*.cue_cards.*' => ['array:question,answer'],
            'lessons.*.cue_cards.*.question' => ['required', 'string', 'max:10000'],
            'lessons.*.cue_cards.*.answer' => ['required', 'string', 'max:10000'],
            'lessons.*.glossary' => ['sometimes', 'array', 'list', 'max:60'],
            'lessons.*.glossary.*' => ['required', 'array:term,meaning'],
            'lessons.*.glossary.*.term' => ['required', 'string', 'max:200'],
            'lessons.*.glossary.*.meaning' => ['required', 'string', 'max:10000'],
            'lessons.*.references' => ['nullable', 'string', 'max:5000'],
            'lessons.*.knowledge_checks' => ['sometimes', 'array', 'list', 'max:50'],
            'lessons.*.knowledge_checks.*' => ['array:kind,difficulty,question_type,prompt,options,correct_option,explanation,scenario_text,scenario_video_url,incorrect_feedback,option_explanations,revisit_section_order'],
            ...collect(SaveLearningCourseQuestionRequest::contentRules($choices))->mapWithKeys(fn ($rules, $field) => ['lessons.*.knowledge_checks.*.'.$field => $rules])->all(),
            'lessons.*.knowledge_checks.*.explanation' => ['required_if:lessons.*.knowledge_checks.*.question_type,fill_blank,numeric,open_ended', 'nullable', 'string', 'max:10000'],
            'lessons.*.reference_links' => ['sometimes', 'array', 'list', 'max:30'],
            'lessons.*.reference_links.*' => ['array:title,url,description'],
            'lessons.*.reference_links.*.title' => ['required', 'string', 'max:200'],
            'lessons.*.reference_links.*.url' => ['required', 'url:https', 'max:2000'],
            'lessons.*.reference_links.*.description' => ['nullable', 'string', 'max:10000'],
            'lessons.*.resource_links' => ['sometimes', 'array', 'list', 'max:30', function ($attribute, $value, $fail) use ($choices): void {
                if ($value && ! in_array('link', $choices['course_resource_kind'] ?? [], true)) $fail('Resource links are disabled in course master data.');
            }],
            'lessons.*.resource_links.*' => ['array:title,url,description'],
            'lessons.*.resource_links.*.title' => ['required', 'string', 'max:200'],
            'lessons.*.resource_links.*.url' => ['required', 'url:https', 'max:2000'],
            'lessons.*.resource_links.*.description' => ['nullable', 'string', 'max:10000'],
            'lesson_image_indices' => ['sometimes', 'array', 'list', 'max:100'],
            'lesson_image_indices.*' => ['required', 'integer', 'between:0,99', 'distinct'],
            'lesson_images' => ['sometimes', 'array', 'max:100'],
            'lesson_images.*' => ['required', 'image', 'mimes:jpg,jpeg,png,webp', 'max:3072', 'dimensions:max_width=6000,max_height=6000'],
            'cover_image' => ['nullable', 'image', 'mimes:jpg,jpeg,png,webp', 'max:3072'],
        ];
    }
}
