<?php

namespace App\Domain\AI\Services;

use App\Domain\AI\Support\AiFailure;
use Illuminate\Support\Facades\DB;

final class AiFeatureCatalog
{
    public const LESSON_ASSISTANT = 'lesson_ai_assistant';

    public const STARTING_POINT = 'course_starting_point';
    public const TRANSLATION = 'content_translate';

    public const DAILY_REVIEW_SCHEMA_VERSION = 3;

    public const FEATURES = [
        'pmp_explain' => ['family' => 'feature:pmp', 'min_plan' => 'plus', 'chat' => true],
        'pmp_followup' => ['family' => 'feature:pmp', 'min_plan' => 'plus', 'chat' => true],
        'scenario_review' => ['family' => 'feature:scenario', 'min_plan' => 'plus', 'chat' => false],
        'daily_challenge_review' => ['family' => 'feature:daily_challenge', 'min_plan' => 'free', 'chat' => false],
        'scenario_comment_review' => ['family' => 'feature:scenario', 'min_plan' => 'plus', 'chat' => false],
        self::STARTING_POINT => ['family' => 'feature:learning', 'min_plan' => 'plus', 'chat' => false],
        'ask_ai' => ['family' => 'feature:ask_ai', 'min_plan' => 'plus', 'chat' => true],
        self::LESSON_ASSISTANT => ['family' => 'feature:ask_ai', 'min_plan' => 'plus', 'chat' => true],
        'interview_answer_review' => ['family' => 'feature:interview', 'min_plan' => 'plus', 'chat' => false],
        'resume_analyze' => ['family' => 'feature:resume', 'min_plan' => 'pro', 'chat' => false],
        'resume_rewrite' => ['family' => 'feature:resume', 'min_plan' => 'plus', 'chat' => false],
        'scenario_generate' => ['family' => 'feature:editorial', 'min_plan' => 'staff', 'chat' => false],
        'trend_draft' => ['family' => 'feature:editorial', 'min_plan' => 'staff', 'chat' => false],
        'newsletter_scan' => ['family' => 'feature:editorial', 'min_plan' => 'staff', 'chat' => false],
        'newsletter_write' => ['family' => 'feature:editorial', 'min_plan' => 'staff', 'chat' => false],
        self::TRANSLATION => ['family' => 'feature:editorial', 'min_plan' => 'staff', 'chat' => false],
    ];

    /** Paid-member operations use the shared wallet, not additional feature caps. */
    public static function usesSharedCredits(string $code): bool
    {
        return in_array(self::FEATURES[$code]['min_plan'] ?? null, ['plus', 'pro'], true);
    }

    /** One paid allowance for PMP and course chat (including the legacy Ask AI alias). */
    public static function usesSharedAssistantAllowance(string $code): bool
    {
        return in_array($code, ['pmp_explain', 'pmp_followup', 'ask_ai', self::LESSON_ASSISTANT], true);
    }

    /** Meter every paid member operation; no legacy unmetered chat mode. */
    public static function requiresPositiveCredits(string $code): bool
    {
        if ($code === 'resume_extract') return true;
        return self::usesSharedCredits($code);
    }

    public static function assertAssistantTariff(string $code, int $tariff): void
    {
        if (self::requiresPositiveCredits($code) && $tariff <= 0) {
            throw new AiFailure('AI_CREDIT_RATE_NOT_CONFIGURED', 503);
        }
    }

    public function get(string $code): object
    {
        if (! array_key_exists($code, self::FEATURES)) {
            throw new AiFailure('FEATURE_UNAVAILABLE', 404);
        }
        $feature = DB::table('ai_features')->where('code', $code)->first();
        if (! $feature || ! $feature->enabled || ! config('pm-ai.enabled')) {
            throw new AiFailure('FEATURE_DISABLED', 503);
        }
        $provider = AiFeatureRouting::primaryProvider($code, $feature->model);
        if ($code === 'trend_draft') $feature->model = app(TrendAiConnection::class)->model($provider, $feature->model);
        if (! is_string($feature->model) || ! app(AiFeatureRouting::class)->compatible($code, $provider, $feature->model)) {
            throw new AiFailure('MODEL_NOT_ALLOWLISTED', 503);
        }
        if ($feature->max_output_tokens < 50 || $feature->max_output_tokens > 5000) {
            throw new AiFailure('INVALID_FEATURE_CONFIGURATION', 503);
        }
        return $feature;
    }

    public function isChat(string $code): bool
    {
        return (bool) (self::FEATURES[$code]['chat'] ?? false);
    }

    public function family(string $code): string
    {
        return self::FEATURES[$code]['family'] ?? 'feature:unknown';
    }

    public function schema(string $feature, int $version = 2): array
    {
        $str = fn () => ['type' => 'string'];
        $strings = fn () => ['type' => 'array', 'items' => $str()];
        $optionalText = ['type' => ['string', 'null']];
        $object = fn (array $properties) => ['type' => 'object', 'additionalProperties' => false,
            'required' => array_keys($properties), 'properties' => $properties];

        return match ($feature) {
            'pmp_explain' => $object(['explanation' => $str(), 'nextStep' => $optionalText]),
            'pmp_followup' => $object(['answer' => $str(), 'nextStep' => $optionalText]),
            self::STARTING_POINT => $object(['recommendations' => ['type' => 'array', 'items' => $object(['slug' => $str(), 'reason' => $str()])]]),
            'ask_ai' => $object(['answer' => $str(), 'nextStep' => $str()]),
            self::LESSON_ASSISTANT => $version < 2 ? $object(['answer' => $str(), 'nextStep' => $str()]) : $object(['answer' => $str(), 'nextStep' => $str(), 'references' => ['type' => 'array', 'items' => ['type' => 'integer']], 'suggested_followups' => $strings()]),
            'scenario_review', 'scenario_comment_review', 'daily_challenge_review' => $object([
                'criteria' => ['type' => 'array', 'items' => $object(['key' => $str(),
                    'points' => ['type' => 'integer'], 'evidence' => $str(),
                    ...($feature === 'daily_challenge_review' && $version >= self::DAILY_REVIEW_SCHEMA_VERSION ? [
                        'positive' => $optionalText, 'improvement' => $optionalText,
                        'suggested_answer' => $str(), 'rational_alternative' => $optionalText,
                    ] : [])])],
                'strengths' => $strings(), 'gaps' => $strings(), 'next_actions' => $strings(),
                'disclaimer' => $str(),
            ]),
            'interview_answer_review' => $object([...($version >= 3 ? ['has_substantive_answer' => ['type' => 'boolean']] : []), 'summary' => $str(), 'strengths' => $strings(), 'improvements' => $strings(), 'suggested_answer' => $str(), ...($version >= 2 ? ['criteria' => $object(array_fill_keys(array_keys(\App\Domain\Interview\InterviewAiReview::WEIGHTS), $object(['points' => ['type' => 'integer'], 'evidence' => $str()])))] : [])]),
            'resume_analyze' => $object(['score' => ['type' => 'integer', 'minimum' => 0, 'maximum' => 100], 'strengths' => $strings(), 'improvements' => $strings(),
                'role_alignment' => $str(), 'disclaimer' => $str()]),
            'resume_rewrite' => $object(['suggested_text' => $str(), 'reason' => $str()]),
            'scenario_generate' => $object(['title' => $str(), 'summary' => $str(),
                'situation' => $str(), 'known_facts' => $strings(), 'topics' => $strings(),
                'difficulty' => $str(), 'focus' => $str(), 'learner_prompt' => $str(),
                'rubric_criteria' => ['type' => 'array', 'items' => $object([
                    'key' => $str(), 'description' => $str(), 'max_points' => ['type' => 'integer'],
                ])], ...($version >= 3 ? ['template_issues' => $strings()] : [])]),
            'trend_draft' => $version >= 4 ? \App\Domain\Careers\Services\CareerTrendArticleTemplate::schema($version === 5) : $object(['title' => $str(), 'summary' => $str(),
                'body_markdown' => $str(), 'source_urls' => $strings(), ...($version >= 3 ? ['quality' => $object(['accuracy'=>['type'=>'integer'], 'credibility'=>['type'=>'integer'], 'relevance'=>['type'=>'integer'], 'originality'=>['type'=>'integer'], 'usefulness'=>['type'=>'integer'], 'notes'=>$str()])] : [])]),
            'newsletter_scan' => $object(['ranked' => ['type' => 'array', 'items' => $object(['index' => ['type' => 'integer'], 'category' => $str(), 'entity' => $str(),
                'similarity' => ['type' => 'integer', 'minimum' => 0, 'maximum' => 100], 'breaking' => ['type' => 'boolean'], 'safe' => ['type' => 'boolean'],
                'relevance' => ['type' => 'integer', 'minimum' => 0, 'maximum' => 100]])]]),
            'newsletter_write' => $object(['title' => $str(), 'entity' => $str(), 'summary' => $str(), 'takeaways' => $strings(), 'body_markdown' => $str(), 'seo_slug' => $str(),
                'meta_description' => $str(), 'hero_alt' => $str(), 'confidence' => ['type' => 'integer', 'minimum' => 0, 'maximum' => 100],
                ...($version >= 2 ? ['presentation' => \App\Domain\Newsletter\Services\NewsletterPresentation::schema()] : []),
                ...($version >= 3 ? ['reference_keys' => \App\Domain\Newsletter\Services\NewsletterReferences::schema()] : []),
                ...($version >= 4 ? ['tags' => \App\Domain\Newsletter\Services\NewsletterTags::schema()] : [])]),
            self::TRANSLATION => $object(['translations' => ['type' => 'array', 'items' => $object(['id' => $str(), 'text' => $str()])]]),
            default => throw new AiFailure('FEATURE_UNAVAILABLE', 404),
        };
    }

    public function validate(string $feature, array $result, ?array $rubric = null, int $version = 2, ?array $schema = null): array
    {
        try {
            $this->validateShape($result, $schema ?? $this->schema($feature, $version));
        } catch (AiFailure $failure) {
            if ($feature === 'scenario_generate' && $version >= 3) {
                $field = $failure->details['field'] ?? '';
                throw new AiFailure(match ($field) {
                    'rubric_criteria' => 'INVALID_ASSESSMENT_CRITERIA',
                    'topics' => 'INVALID_TAGS',
                    'known_facts' => 'INVALID_KEY_FACTS',
                    'title' => 'INVALID_TITLE',
                    'summary' => 'INVALID_TAKEAWAY',
                    'situation' => 'INVALID_SCENARIO',
                    'learner_prompt' => 'INVALID_DECISION_QUESTION',
                    'focus' => 'TOPIC_MISMATCH',
                    'difficulty' => 'DIFFICULTY_MISMATCH',
                    'template_issues' => 'TEMPLATE_MISMATCH',
                    default => 'INVALID_AI_RESPONSE',
                }, 503);
            }
            throw $failure;
        }
        if ($feature === 'interview_answer_review') {
            foreach (['strengths', 'improvements'] as $field) {
                if (count($result[$field]) < ($field === 'strengths' && $version >= 2 ? 0 : 1) || count($result[$field]) > 5 || array_filter($result[$field], fn ($item) => mb_strlen($item) > 500)) {
                    throw new AiFailure('INVALID_AI_RESPONSE', 503);
                }
            }
            if (mb_strlen($result['summary']) > 1500 || mb_strlen($result['suggested_answer']) > 4000) throw new AiFailure('INVALID_AI_RESPONSE', 503);
            if ($version >= 3) $result = \App\Domain\Interview\InterviewAiReview::enforceSubstance($result);
            if ($version >= 2) $result['score'] = \App\Domain\Interview\InterviewAiReview::score($result['criteria']);
        }
        if ($feature === 'scenario_generate') {
            $criteria = $result['rubric_criteria'];
            $keys = array_column($criteria, 'key');
            $invalid = static fn (string $code) => new AiFailure($version >= 3 ? $code : 'INVALID_AI_RESPONSE', 503);
            if (count($criteria) < 2 || count($criteria) > 5
                || count(array_unique($keys)) !== count($keys)
                || array_sum(array_column($criteria, 'max_points')) !== 10) {
                throw $invalid('INVALID_ASSESSMENT_CRITERIA');
            }
            if (count($result['known_facts']) < 2 || count($result['known_facts']) > 8) throw $invalid('INVALID_KEY_FACTS');
            if (count($result['topics']) < 1 || count($result['topics']) > 5) throw $invalid('INVALID_TAGS');
            foreach (['title' => [180, 'INVALID_TITLE'], 'summary' => [1500, 'INVALID_TAKEAWAY'],
                'situation' => [6000, 'INVALID_SCENARIO'], 'learner_prompt' => [1500, 'INVALID_DECISION_QUESTION']] as $field => [$max, $code]) {
                if (mb_strlen($result[$field]) > $max) throw $invalid($code);
            }
            foreach ($criteria as $criterion) {
                if (! preg_match('/^[a-z][a-z0-9_]{0,59}$/', $criterion['key'])
                    || $criterion['max_points'] < 1 || $criterion['max_points'] > 10
                    || mb_strlen($criterion['description']) > 500) {
                    throw $invalid('INVALID_ASSESSMENT_CRITERIA');
                }
            }
        }
        if (in_array($feature, ['scenario_review', 'scenario_comment_review', 'daily_challenge_review'], true)) {
            if (! $rubric || ! is_array($rubric['criteria'] ?? null)) {
                throw new AiFailure('RUBRIC_MISSING', 422);
            }
            $allowed = collect($rubric['criteria'])->keyBy('key');
            if (count($result['criteria']) !== $allowed->count()) {
                throw new AiFailure('INVALID_AI_RESPONSE', 503);
            }
            $seen = [];
            $sum = 0;
            foreach ($result['criteria'] as $criterion) {
                $key = $criterion['key'];
                $limit = $allowed->get($key);
                if (! $limit || isset($seen[$key]) || $criterion['points'] < 0
                    || $criterion['points'] > (int) $limit['max_points']
                    || trim($criterion['evidence']) === '') {
                    throw new AiFailure('INVALID_AI_RESPONSE', 503);
                }
                if ($feature === 'daily_challenge_review' && $version >= self::DAILY_REVIEW_SCHEMA_VERSION) {
                    foreach (['evidence', 'positive', 'improvement', 'suggested_answer', 'rational_alternative'] as $field) {
                        if (mb_strlen($criterion[$field] ?? '') > 600) {
                            throw new AiFailure('INVALID_AI_RESPONSE', 503);
                        }
                    }
                    if (($criterion['points'] > 0 && $criterion['positive'] === null)
                        || ($criterion['points'] < (int) $limit['max_points'] && $criterion['improvement'] === null)) {
                        throw new AiFailure('INVALID_AI_RESPONSE', 503);
                    }
                }
                $seen[$key] = true;
                $sum += $criterion['points'];
            }
            if ($feature === 'daily_challenge_review' && (int) ($rubric['max_score'] ?? -1) !== 10) {
                throw new AiFailure('INVALID_RUBRIC', 503);
            }
            $result['total_score'] = $sum; // Deterministic Laravel sum; never model-authored score.
        }
        return $result;
    }

    private function validateShape(mixed $value, array $schema, int $depth = 0, string $field = ''): void
    {
        if ($depth > 8) {
            throw new AiFailure('INVALID_AI_RESPONSE', 503, details: ['field' => $field]);
        }
        if (isset($schema['anyOf']) && is_array($schema['anyOf'])) {
            foreach ($schema['anyOf'] as $branch) {
                try {
                    $this->validateShape($value, $branch, $depth + 1, $field);
                    return;
                } catch (AiFailure) {
                }
            }
            throw new AiFailure('INVALID_AI_RESPONSE', 503, details: ['field' => $field]);
        }
        $types = (array) ($schema['type'] ?? []);
        if (in_array('null', $types, true) && $value === null) {
            return;
        }
        $nonNull = array_values(array_diff($types, ['null']));
        if (count($nonNull) > 1) {
            foreach ($nonNull as $candidate) {
                try {
                    $this->validateShape($value, [...$schema, 'type' => $candidate], $depth, $field);
                    return;
                } catch (AiFailure) {
                }
            }
            throw new AiFailure('INVALID_AI_RESPONSE', 503, details: ['field' => $field]);
        }
        $type = $nonNull[0] ?? '';
        if ($type === 'object') {
            if (! is_array($value) || array_is_list($value) || array_keys($value) !== array_keys($schema['properties'])) {
                // Order is not significant for JSON objects.
                if (! is_array($value) || array_is_list($value)
                    || array_diff(array_keys($schema['properties']), array_keys($value))
                    || array_diff(array_keys($value), array_keys($schema['properties']))) {
                    throw new AiFailure('INVALID_AI_RESPONSE', 503, details: ['field' => $field ?: (is_array($value) ? (string) (array_values(array_diff(array_keys($schema['properties']), array_keys($value)))[0] ?? '') : '')]);
                }
            }
            foreach ($schema['properties'] as $key => $child) {
                $this->validateShape($value[$key], $child, $depth + 1, $field ?: $key);
            }
        } elseif ($type === 'array') {
            if (! is_array($value) || ! array_is_list($value) || count($value) > 40) {
                throw new AiFailure('INVALID_AI_RESPONSE', 503, details: ['field' => $field]);
            }
            foreach ($value as $item) {
                $this->validateShape($item, $schema['items'], $depth + 1, $field);
            }
        } elseif ($type === 'string') {
            if (! is_string($value) || trim($value) === '' || mb_strlen($value) > 12000) {
                throw new AiFailure('INVALID_AI_RESPONSE', 503, details: ['field' => $field]);
            }
        } elseif (($type === 'integer' && (! is_int($value) || $value < ($schema['minimum'] ?? PHP_INT_MIN) || $value > ($schema['maximum'] ?? PHP_INT_MAX)))
            || ($type === 'number' && ((! is_int($value) && ! is_float($value)) || $value < ($schema['minimum'] ?? -INF) || $value > ($schema['maximum'] ?? INF)))
            || ($type === 'boolean' && ! is_bool($value))) {
            throw new AiFailure('INVALID_AI_RESPONSE', 503, details: ['field' => $field]);
        }
    }
}
