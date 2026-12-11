<?php

namespace Tests\Support;

/** Recorded-contract fixtures for metered Responses operations; no external API needed. */
final class AiResponsesFixture
{
    public static function completed(array $result): array
    {
        return [
            'id' => 'resp_synthetic_test', 'model' => 'gpt-5-nano', 'status' => 'completed',
            'output' => [['content' => [['type' => 'output_text', 'text' => json_encode($result, JSON_THROW_ON_ERROR)]]]],
            'usage' => ['input_tokens' => 70, 'output_tokens' => 30, 'input_tokens_details' => ['cached_tokens' => 0]],
        ];
    }

    public static function rubric(): array
    {
        return [
            ['key' => 'risk', 'description' => 'Assess impact and uncertainty; full credit for both, partial for one, none for neither.', 'max_points' => 4],
            ['key' => 'action', 'description' => 'Choose a defensible response; full credit for a justified choice, partial for a choice alone, none for no response.', 'max_points' => 3],
            ['key' => 'communication', 'description' => 'Identify stakeholders and communication; full credit for both, partial for one, none for neither.', 'max_points' => 3],
        ];
    }

    public static function challenge(): array
    {
        return [
            'title' => 'Project scenario', 'summary' => 'Compare delivery options.',
            'situation' => 'A supplier delay threatens the delivery schedule.',
            'known_facts' => ['A deadline exists', 'An alternative is available'],
            'topics' => ['Planning', 'Risk'], 'difficulty' => 'Intermediate',
            'focus' => 'Project management', 'learner_prompt' => 'Which response would you choose and why?',
            'rubric_criteria' => self::rubric(),
        ];
    }
}
