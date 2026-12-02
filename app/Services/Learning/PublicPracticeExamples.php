<?php

namespace App\Services\Learning;

use Illuminate\Support\Str;

/** Public, unscored author-supplied examples, deliberately outside the private bank. */
final class PublicPracticeExamples
{
    public static function errors(array $example): array
    {
        if (empty($example['question_type'])) {
            return trim((string) ($example['answer'] ?? '')) === '' ? ['answer' => 'Provide the sample answer.'] : [];
        }
        if (QuestionAnswers::choices($example['question_type'])) {
            $keys = $example['question_type'] === 'true_false' ? ['A', 'B'] : ['A', 'B', 'C', 'D'];
            foreach ($keys as $key) {
                if (trim((string) ($example['option_explanations'][$key] ?? '')) === '') {
                    return ['option_explanations.'.$key => 'Provide an explanation for this option.'];
                }
            }
        }
        return QuestionAnswers::errors($example);
    }

    public static function prepare(array $examples): array
    {
        $seen = [];
        foreach ($examples as &$example) {
            $id = $example['id'] ?? null;
            if (! $id || isset($seen[$id])) $id = (string) Str::uuid();
            $seen[$id] = true;
            $example['id'] = $id;
            if (! empty($example['question_type'])) {
                $example = QuestionAnswers::prepare($example);
                unset($example['answer']);
            }
        }
        return $examples;
    }
}
