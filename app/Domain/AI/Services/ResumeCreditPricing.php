<?php

namespace App\Domain\AI\Services;

/** Usage-based member credits, separate from provider USD accounting. */
final class ResumeCreditPricing
{
    public const TOKENS_PER_UNIT = 1000;
    public const MAX_ACCEPTED = 100000;
    public const INPUT_CHARS = 5000;
    // Allow for JSON/schema framing and language/scope instructions added by the worker.
    private const FRAMING_TOKENS = 1024;

    public static function charge(int $tokens, int $rate): int
    {
        if ($tokens <= 0 || $rate <= 0) {
            return 0;
        }

        return intdiv($tokens * $rate + self::TOKENS_PER_UNIT - 1, self::TOKENS_PER_UNIT);
    }

    public static function overhead(string $prompt, int $maxOutput): int
    {
        return strlen($prompt) + strlen(ResumeWritingGuidance::INSTRUCTIONS) + strlen(ResumeWritingGuidance::TAILORING) + self::FRAMING_TOKENS + $maxOutput;
    }

    /** Conservative byte-based hold, not a final token count. No extra tokenization/API call. */
    public static function hold(array $context, string $prompt, int $maxOutput, int $rate): int
    {
        $bytes = strlen(json_encode($context, JSON_THROW_ON_ERROR | JSON_UNESCAPED_UNICODE));
        // Uploaded documents are only extracted after admission by the worker.
        if (($context['subject_type'] ?? null) === 'profile_resume') {
            $bytes += self::INPUT_CHARS * 6;
        }

        return self::charge($bytes + self::overhead($prompt, $maxOutput), $rate);
    }

    /** Include the mandatory scoring guidance and schema framing in the interview reservation. */
    public static function interviewHold(array $context, string $prompt, int $maxOutput, int $rate): int
    {
        $bytes = strlen(json_encode($context, JSON_THROW_ON_ERROR | JSON_UNESCAPED_UNICODE));
        $overhead = strlen($prompt) + strlen(\App\Domain\Interview\InterviewAiReview::INSTRUCTIONS)
            + strlen(\App\Domain\Interview\InterviewAiReview::SUBSTANCE_INSTRUCTIONS)
            + self::FRAMING_TOKENS + $maxOutput;

        return self::charge($bytes + $overhead, $rate);
    }

    /** Charge actual successful generation only, never more than the authorized hold. */
    public static function settle(array $result, int $rate, int $held): int
    {
        $tokens = (int) ($result['generation_tokens'] ?? ((int) $result['input_tokens'] + (int) $result['output_tokens']));

        return min($held, self::charge($tokens, $rate));
    }
}
