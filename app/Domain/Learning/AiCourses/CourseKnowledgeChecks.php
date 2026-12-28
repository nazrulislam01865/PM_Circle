<?php

namespace App\Domain\Learning\AiCourses;

use App\Http\Requests\Admin\SaveLearningCourseQuestionRequest;
use App\Services\Learning\QuestionAnswers;
use App\Support\Admin\CourseMasterData;
use App\Support\Admin\QuestionTypeMasterData;
use Illuminate\Support\Facades\Validator;

/**
 * Lesson knowledge checks use the course question bank rules: SaveLearningCourseQuestionRequest::contentRules
 * with the active course master data, the course editor's explanation rule and QuestionAnswers::errors.
 * Stored shape (snake_case): kind, difficulty, question_type, prompt, scenario_text, options{A,B,C,D}, correct_option, explanation.
 */
final class CourseKnowledgeChecks
{
    public const FIELDS = ['kind', 'difficulty', 'question_type', 'prompt', 'scenario_text', 'options', 'correct_option', 'explanation'];

    public const LETTERS = ['A', 'B', 'C', 'D'];

    /** How each answer behaviour is authored, sent to the model with the allowed types. */
    public const ANSWER_FORMATS = [
        'single_choice' => 'Four different options A-D; correct_option is the one correct letter, e.g. "B".',
        'multiple_choice' => 'Four different options A-D; correct_option lists two or more correct letters separated by commas, e.g. "A,C".',
        'true_false' => 'A statement to judge. Options A = "True" and B = "False", C and D null; correct_option is "A" or "B".',
        'fill_blank' => 'A sentence with a blank shown as "____". Options all null; correct_option lists the accepted answers, one per line.',
        'numeric' => 'A calculation with one numeric answer. Options all null; correct_option is a plain decimal number without units or separators.',
        'open_ended' => 'A short written response. Options all null; correct_option is a model answer; explanation says what a good answer includes.',
    ];

    /**
     * Active course master data for knowledge checks.
     *
     * @return array{question_type: list<string>, course_question_kind: list<string>, course_question_difficulty: list<string>}
     */
    public static function choices(): array
    {
        $values = CourseMasterData::values();

        return [
            'question_type' => array_values(array_intersect($values[QuestionTypeMasterData::CATEGORY] ?? [], QuestionAnswers::TYPES)),
            'course_question_kind' => array_values(array_intersect($values['course_question_kind'] ?? [], ['question', 'scenario'])),
            'course_question_difficulty' => array_values(array_intersect($values['course_question_difficulty'] ?? [], ['Easy', 'Moderate', 'Hard'])),
        ];
    }

    /**
     * Options for the authoring screens (Create + Workspace `options`).
     *
     * @return array{questionTypes: list<array{value: string, label: string}>, difficulties: list<array{value: string, label: string}>, questionKinds: list<array{value: string, label: string}>}
     */
    public static function options(): array
    {
        $all = CourseMasterData::options();
        $pick = fn (string $category, array $allowed): array => array_values(array_filter($all[$category] ?? [], fn (array $option): bool => in_array($option['value'], $allowed, true)));

        return [
            'questionTypes' => $pick(QuestionTypeMasterData::CATEGORY, QuestionAnswers::TYPES),
            'difficulties' => $pick('course_question_difficulty', ['Easy', 'Moderate', 'Hard']),
            'questionKinds' => $pick('course_question_kind', ['question', 'scenario']),
        ];
    }

    /**
     * What the model may choose from, with each type's answer format.
     *
     * @return array<string, mixed>
     */
    public static function modelRules(): array
    {
        $choices = self::choices();
        $labels = array_column(CourseMasterData::options()[QuestionTypeMasterData::CATEGORY] ?? [], 'label', 'value');

        return [
            'allowed_question_types' => array_map(fn (string $type): array => ['question_type' => $type, 'label' => $labels[$type] ?? $type, 'answer_format' => self::ANSWER_FORMATS[$type]], $choices['question_type']),
            'allowed_kinds' => array_map(fn (string $kind): array => ['kind' => $kind, 'meaning' => $kind === 'scenario' ? 'Starts from a short workplace situation in scenario_text.' : 'A direct question; scenario_text is null.'], $choices['course_question_kind']),
            'allowed_difficulties' => $choices['course_question_difficulty'],
        ];
    }

    /**
     * Trim a check into the stored shape. Unused options become ''. A plain question drops scenario text unless $dropScenario is false (then the editor rule reports it).
     *
     * @param  array<string, mixed>  $check
     * @return array{kind: string, difficulty: string, question_type: string, prompt: string, scenario_text: string, options: array{A: string, B: string, C: string, D: string}, correct_option: string, explanation: string}
     */
    public static function normalize(array $check, bool $dropScenario = true): array
    {
        $text = fn (mixed $value): string => is_string($value) || is_int($value) || is_float($value) ? trim((string) $value) : '';
        $type = $text($check['question_type'] ?? '');
        $options = is_array($check['options'] ?? null) ? $check['options'] : [];
        $letters = [];
        foreach (self::LETTERS as $letter) {
            $letters[$letter] = match (true) {
                $type === 'true_false' => ['A' => 'True', 'B' => 'False'][$letter] ?? '',
                QuestionAnswers::choices($type) => $text($options[$letter] ?? ''),
                default => '',
            };
        }
        $kind = $text($check['kind'] ?? '');

        return [
            'kind' => $kind, 'difficulty' => $text($check['difficulty'] ?? ''), 'question_type' => $type,
            'prompt' => $text($check['prompt'] ?? ''), 'scenario_text' => $dropScenario && $kind === 'question' ? '' : $text($check['scenario_text'] ?? ''),
            'options' => $letters, 'correct_option' => $text($check['correct_option'] ?? ''), 'explanation' => $text($check['explanation'] ?? ''),
        ];
    }

    /**
     * The course editor's errors for one check, keyed by field.
     *
     * @param  array<string, mixed>  $check
     * @param  array<string, list<string>>|null  $choices
     * @return array<string, string>
     */
    public static function errors(array $check, ?array $choices = null): array
    {
        $choices ??= self::choices();
        $data = self::bankShape($check);
        $validator = Validator::make($data, [
            ...SaveLearningCourseQuestionRequest::contentRules($choices),
            'question_type' => ['required', ...array_slice(SaveLearningCourseQuestionRequest::contentRules($choices)['question_type'], 1)],
            'explanation' => ['required_if:question_type,fill_blank,numeric,open_ended', 'nullable', 'string', 'max:10000'],
        ]);
        if ($validator->fails()) {
            return array_map(fn (array $messages): string => (string) $messages[0], $validator->errors()->toArray());
        }

        return QuestionAnswers::errors($data);
    }

    /**
     * Valid checks only, normalised to the stored shape.
     *
     * @param  array<int, mixed>  $checks
     * @param  array<string, list<string>>|null  $choices
     * @return list<array<string, mixed>>
     */
    public static function valid(array $checks, ?array $choices = null): array
    {
        $choices ??= self::choices();
        $valid = [];
        foreach ($checks as $check) {
            if (is_array($check) && self::errors(self::normalize($check), $choices) === []) {
                $valid[] = self::normalize($check);
            }
        }

        return $valid;
    }

    /**
     * The shape the question bank and SaveLearningCourseRequest expect: blank fields left out.
     *
     * @param  array<string, mixed>  $check
     * @return array<string, mixed>
     */
    public static function bankShape(array $check): array
    {
        $check = self::normalize($check, false);
        $options = array_filter($check['options'], fn (string $option): bool => $option !== '');

        return array_filter([
            'kind' => $check['kind'], 'difficulty' => $check['difficulty'], 'question_type' => $check['question_type'],
            'prompt' => $check['prompt'], 'scenario_text' => $check['scenario_text'],
            'options' => QuestionAnswers::choices($check['question_type']) ? $options : null,
            'correct_option' => $check['correct_option'], 'explanation' => $check['explanation'],
        ], fn (mixed $value): bool => $value !== '' && $value !== null);
    }

    /**
     * Read a stored lesson's checks for presentation and checks (old drafts have none).
     *
     * @param  array<string, mixed>|null  $content
     * @return list<array<string, mixed>>
     */
    public static function stored(?array $content): array
    {
        $checks = $content['knowledge_checks'] ?? [];

        return is_array($checks) ? array_values(array_map(fn (mixed $check): array => self::normalize(is_array($check) ? $check : []), $checks)) : [];
    }
}
