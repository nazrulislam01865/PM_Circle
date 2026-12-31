<?php

namespace App\Http\Requests\Admin\AiCourses;

use App\Domain\Learning\AiCourses\CourseKnowledgeChecks;
use App\Domain\Learning\AiCourses\CourseReviewWorkflow;
use Illuminate\Contracts\Validation\Validator;
use Illuminate\Validation\ValidationException;

/**
 * Lengths only for the base lesson. Completeness is checked by the workflow so every failure shows the prototype message.
 * Knowledge checks use the course question bank rules and report field errors as knowledge_checks.{i}.{field}.
 */
final class SaveAiCourseLessonContentRequest extends AiCourseFormRequest
{
    private const DETAILED = ['knowledge_checks', 'glossary', 'scenario', 'faq'];

    /** @return array<string, mixed> */
    public function rules(): array
    {
        return [
            'blocks' => ['required', 'array', 'list', 'min:1', 'max:12'],
            'blocks.*' => ['array:title,text'],
            'blocks.*.title' => ['nullable', 'string', 'max:100'],
            'blocks.*.text' => ['nullable', 'string', 'max:6000'],
            // AI may write several takeaways of up to 800 characters each.
            'takeaways' => ['nullable', 'string', 'max:6000'],
            'prompt' => ['nullable', 'string', 'max:1600'],
            'front' => ['nullable', 'string', 'max:240'],
            'back' => ['nullable', 'string', 'max:400'],
            'q' => ['nullable', 'string', 'max:350'],
            'a' => ['nullable', 'string', 'max:300'],
            'b' => ['nullable', 'string', 'max:300'],
            'c' => ['nullable', 'string', 'max:300'],
            'correct' => ['required', 'integer', 'in:0,1,2'],
            'why' => ['nullable', 'string', 'max:900'],
            'knowledge_checks' => ['sometimes', 'array', 'list', 'max:10'],
            'knowledge_checks.*' => ['array:'.implode(',', CourseKnowledgeChecks::FIELDS)],
            'knowledge_checks.*.kind' => ['nullable', 'string', 'max:20'],
            'knowledge_checks.*.difficulty' => ['nullable', 'string', 'max:20'],
            'knowledge_checks.*.question_type' => ['nullable', 'string', 'max:40'],
            'knowledge_checks.*.prompt' => ['nullable', 'string', 'max:10000'],
            'knowledge_checks.*.scenario_text' => ['nullable', 'string', 'max:10000'],
            'knowledge_checks.*.options' => ['nullable', 'array:A,B,C,D'],
            'knowledge_checks.*.options.*' => ['nullable', 'string', 'max:10000'],
            'knowledge_checks.*.correct_option' => ['nullable', 'string', 'max:10000'],
            'knowledge_checks.*.explanation' => ['nullable', 'string', 'max:10000'],
            'knowledge_checks.*.option_explanations' => ['nullable', 'array:A,B,C,D'],
            'knowledge_checks.*.option_explanations.*' => ['nullable', 'string', 'max:10000'],
            'knowledge_checks.*.revisit_section_order' => ['nullable', 'integer', 'between:1,40'],
            'reading_heading' => ['sometimes', 'nullable', 'string', 'max:200'],
            'example' => ['sometimes', 'nullable', 'string', 'max:2600'],
            'when_to_apply' => ['sometimes', 'nullable', 'string', 'max:1600'],
            'glossary' => ['sometimes', 'array', 'list', 'max:20'],
            'glossary.*' => ['array:term,meaning'],
            'glossary.*.term' => ['required', 'string', 'max:200'],
            'glossary.*.meaning' => ['required', 'string', 'max:2000'],
            'scenario' => ['sometimes', 'nullable', 'array:question,answer'],
            'scenario.question' => ['nullable', 'required_with:scenario.answer', 'string', 'max:6000'],
            'scenario.answer' => ['nullable', 'required_with:scenario.question', 'string', 'max:6000'],
            'faq' => ['sometimes', 'array', 'list', 'max:10'],
            'faq.*' => ['array:question,answer'],
            'faq.*.question' => ['required', 'string', 'max:2000'],
            'faq.*.answer' => ['required', 'string', 'max:2000'],
        ];
    }

    public function withValidator(Validator $validator): void
    {
        $validator->after(function (Validator $validator): void {
            if ($validator->errors()->isNotEmpty() || ! is_array($checks = $this->input('knowledge_checks'))) {
                return;
            }
            $choices = CourseKnowledgeChecks::choices();
            foreach (array_values($checks) as $index => $check) {
                foreach (CourseKnowledgeChecks::errors(is_array($check) ? $check : [], $choices) as $field => $message) {
                    $validator->errors()->add("knowledge_checks.{$index}.{$field}", $message);
                }
            }
        });
    }

    protected function message(string $field): array
    {
        return ['content', CourseReviewWorkflow::CONTENT_ERROR];
    }

    protected function failedValidation(Validator $validator): void
    {
        $messages = [];
        foreach ($validator->errors()->messages() as $field => $list) {
            $detailed = in_array(explode('.', $field)[0], self::DETAILED, true);
            [$key, $message] = $detailed ? [$field, (string) $list[0]] : $this->message($field);
            $messages[$key] ??= $message;
        }
        throw ValidationException::withMessages($messages)->redirectTo($this->getRedirectUrl());
    }
}
