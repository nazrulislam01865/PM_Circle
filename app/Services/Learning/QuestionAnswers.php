<?php

namespace App\Services\Learning;

use Illuminate\Validation\ValidationException;

/** Common authoring and deterministic grading rules for lesson and course practice questions. */
final class QuestionAnswers
{
    public const TYPES = ['single_choice', 'multiple_choice', 'true_false', 'fill_blank', 'numeric', 'open_ended'];

    public static function type(array $question): string
    {
        return $question['question_type'] ?? $question['questionType'] ?? 'single_choice';
    }

    public static function choices(string $type): bool
    {
        return in_array($type, ['single_choice', 'multiple_choice', 'true_false'], true);
    }

    public static function letters(string $value): array
    {
        $parts = array_map('trim', explode(',', strtoupper($value)));
        sort($parts, SORT_STRING);
        return $parts;
    }

    /** Compare decimal numbers exactly, without floating-point rounding. */
    public static function decimal(string $value): ?string
    {
        $value = trim($value);
        if (strlen($value) > 100 || ! preg_match('/^([+-]?)(\d+)(?:\.(\d+))?$/D', $value, $parts)) return null;
        $whole = ltrim($parts[2], '0') ?: '0';
        $fraction = rtrim($parts[3] ?? '', '0');
        return ($parts[1] === '-' && ($whole !== '0' || $fraction !== '') ? '-' : '').$whole.($fraction !== '' ? '.'.$fraction : '');
    }

    public static function normalizedText(string $value): string
    {
        return mb_strtolower(trim(preg_replace('/\s+/u', ' ', $value) ?? $value));
    }

    /** Validate author-supplied answer keys before persistence. */
    public static function errors(array $question): array
    {
        if (($question['kind'] ?? null) === 'question' && (trim((string) ($question['scenario_text'] ?? '')) !== '' || trim((string) ($question['scenario_video_url'] ?? '')) !== '')) {
            return ['kind' => 'Choose Scenario-based question when scenario text or video is provided.'];
        }
        $type = self::type($question);
        $options = $question['options'] ?? [];
        $key = $question['correct_option'] ?? '';
        if (! is_string($type) || ! in_array($type, self::TYPES, true) || ! is_array($options) || ! is_string($key)) return ['correct_option' => 'Invalid question type or answer key.'];
        $key = trim($key);
        if ($key === '') return ['correct_option' => 'Provide the correct answer or sample answer.'];
        if (self::choices($type)) {
            $keys = $type === 'true_false' ? ['A', 'B'] : ['A', 'B', 'C', 'D'];
            if ($type !== 'true_false') {
                $values = [];
                foreach ($keys as $letter) {
                    if (! is_string($options[$letter] ?? null) || trim($options[$letter]) === '') return ['options' => 'Provide all four answer options.'];
                    $values[] = self::normalizedText($options[$letter]);
                }
                if (count(array_unique($values)) !== count($keys)) return ['options' => 'Enter different answer options.'];
            }
            $selected = self::letters($key);
            if (array_diff($selected, $keys) || count($selected) !== count(array_unique($selected)) || ($type === 'multiple_choice' ? count($selected) < 2 : count($selected) !== 1)) return ['correct_option' => $type === 'multiple_choice' ? 'Select at least two different correct options.' : 'Select one correct option.'];
            // A missing map is accepted for legacy workbooks and existing questions.
            // New authoring forms and templates supply a map, even when cells are blank.
            if (isset($question['option_explanations'])) {
                $reasons = $question['option_explanations'];
                if (! is_array($reasons) || array_diff(array_keys($reasons), $keys)) return ['option_explanations' => 'Provide explanations only for the available options.'];
                foreach ($keys as $letter) {
                    $reason = $reasons[$letter] ?? '';
                    if (! is_string($reason) || mb_strlen($reason) > 10000) return ['option_explanations.'.$letter => 'Use at most 10,000 characters for each option explanation.'];
                    if (! in_array($letter, $selected, true) && trim($reason) === '') return ['option_explanations.'.$letter => 'Explain why option '.$letter.' is incorrect.'];
                }
                if (trim((string) ($question['explanation'] ?? '')) === '') {
                    foreach ($selected as $letter) {
                        if (trim((string) ($reasons[$letter] ?? '')) === '') return ['option_explanations.'.$letter => 'Explain why option '.$letter.' is correct.'];
                    }
                }
            }
        } elseif ($type === 'numeric' && self::decimal($key) === null) {
            return ['correct_option' => 'Enter a valid decimal number, without a unit or thousands separator.'];
        } elseif ($type === 'fill_blank' && array_filter(array_map('trim', preg_split('/\R/u', $key) ?: []), fn ($value) => $value !== '') === []) {
            return ['correct_option' => 'Enter at least one accepted answer.'];
        }
        return [];
    }

    public static function prepare(array $question): array
    {
        if ($errors = self::errors($question)) throw ValidationException::withMessages($errors);
        $type = self::type($question);
        $question['question_type'] = $type;
        if (($question['kind'] ?? null) === 'question') {
            $question['scenario_text'] = null;
            $question['scenario_video_url'] = null;
        }
        $key = trim($question['correct_option']);
        if ($type === 'true_false') $question['options'] = ['A' => 'True', 'B' => 'False'];
        elseif (! self::choices($type)) $question['options'] = [];
        $question['correct_option'] = self::choices($type) ? implode(',', self::letters($key)) : ($type === 'numeric' ? self::decimal($key) : $key);
        if (array_key_exists('option_explanations', $question)) {
            $question['option_explanations'] = self::choices($type) && is_array($question['option_explanations'])
                ? array_filter(array_map(fn ($reason) => trim((string) $reason), $question['option_explanations']), fn ($reason) => $reason !== '') ?: null
                : null;
        } elseif (! self::choices($type)) {
            $question['option_explanations'] = null;
        }
        return $question;
    }

    public static function validAnswer(array $question, string $answer): bool
    {
        $type = self::type($question);
        if (trim($answer) === '') return false;
        if ($type === 'numeric') return self::decimal($answer) !== null;
        if (! self::choices($type)) return true;
        $letters = self::letters($answer);
        return ! array_diff($letters, array_keys($question['options'] ?? [])) && count(array_unique($letters)) === count($letters) && ($type === 'multiple_choice' || count($letters) === 1);
    }

    /** null means self-review, never a correct/incorrect automated grade. */
    public static function grade(array $question, ?string $answer): ?bool
    {
        $type = self::type($question);
        if ($type === 'open_ended') return null;
        if ($answer === null || ! self::validAnswer($question, $answer)) return false;
        $key = (string) ($question['correct_option'] ?? $question['correct'] ?? '');
        return match ($type) {
            'multiple_choice', 'single_choice', 'true_false' => self::letters($key) === self::letters($answer),
            'numeric' => self::decimal($key) !== null && self::decimal($key) === self::decimal($answer),
            'fill_blank' => in_array(self::normalizedText($answer), array_map(self::normalizedText(...), preg_split('/\R/u', $key) ?: []), true),
            default => false,
        };
    }
}
