<?php

namespace App\Domain\Careers\Services;

/** Bounded, separately metered report generation; never replay an unknown outcome. */
final class CareerTrendGeneration
{
    public const RETRYABLE = ['OUTPUT_TRUNCATED', 'TREND_SAFETY_TRUNCATED', 'INVALID_AI_RESPONSE', 'TREND_QUALITY_BELOW_MINIMUM', 'TREND_REPEATED_CONTENT', 'UNVERIFIED_SOURCES'];

    public static function canCorrect(array $settings, int $attempt, string $code): bool
    {
        return ! empty($settings['research_retry']) && $attempt < min(3, max(1, (int) ($settings['research_attempts'] ?? 1)))
            && in_array($code, self::RETRYABLE, true);
    }

    public static function qualityHeld(?string $json): bool
    {
        $quality = json_decode($json ?? 'null', true);
        return is_array($quality) && isset($quality['score'], $quality['minimum']) && $quality['score'] < $quality['minimum'];
    }

    public static function outputAllowance(int $configured, int $attempt, int $minimum, int $retryMaximum): int
    {
        $base = max(1, $configured, $minimum);
        $ceiling = max($base, $retryMaximum);
        return $attempt > 1 ? min($ceiling, $base * 2) : $base;
    }

    public static function safetyAllowance(int $attempt = 1, ?int $pinned = null): int
    {
        if ($pinned !== null) return max(512, min(4096, $pinned));
        $base = max(512, min(4096, (int) config('pm-ai.trend_generation_safety_tokens', 1024)));
        return $attempt > 1 ? min(4096, $base * 2) : $base;
    }

    public static function corrective(string $code): string
    {
        return match ($code) {
            'OUTPUT_TRUNCATED', 'INCOMPLETE_AI_RESPONSE', 'TREND_SAFETY_TRUNCATED', 'INVALID_AI_RESPONSE' => 'Keep every selected section concise. Complete the entire JSON object, including required citations and assessment, before ending.',
            'UNVERIFIED_SOURCES' => 'Copy source URLs exactly from the supplied evidence. Do not invent or modify links.',
            'TREND_QUALITY_BELOW_MINIMUM' => 'Address weak assessment criteria using the supplied evidence: narrow the scope, cite exact URLs for findings, state limitations, and give specific actions for the configured audience. Assess the revised report honestly; do not inflate scores.',
            'TREND_REPEATED_CONTENT' => 'Correct the identified repeated title or summary. Follow the title instructions, use a specific headline grounded in the evidence, and never repeat a generic report label plus the date. Choose a materially different evidence-supported angle when the summary repeats.',
            default => '',
        };
    }

    /** Separate content decisions from authentication and transport errors. */
    public static function rejectionMessage(?array $diagnostics): string
    {
        $stage = match ($diagnostics['stage'] ?? null) {
            'input' => 'input safety screening',
            'generation' => 'report generation',
            'output' => 'output safety screening',
            default => 'an undetermined processing stage',
        };
        $origin = match ($diagnostics['reason'] ?? null) {
            'classifier_denied' => 'The application safety classifier rejected the content',
            'content_filter', 'SAFETY' => 'The AI provider safety filter stopped the response',
            default => 'The content did not pass a safety check',
        };
        return $origin.' during '.$stage.'. This is not an API key permission error. Review the request guidance and evidence before retrying. If this was a connection test using the built-in sample, inspect the configured model and run history.';
    }

    public static function diagnostics(array $details, object $request, string $code): string
    {
        // Only bounded operational metadata; never store raw provider output or prompts.
        $stage = $details['stage'] ?? 'validation';
        $reason = $details['reason'] ?? null;
        return json_encode([
            'stage' => in_array($stage, ['input','generation','output','validation'], true) ? $stage : 'validation',
            'reason' => in_array($reason, ['max_output_tokens','content_filter','MAX_TOKENS','SAFETY','classifier_denied'], true) ? $reason : null,
            'code' => $code,
            'output_tokens' => isset($details['output_tokens']) ? (int) $details['output_tokens'] : null,
            'output_limit' => isset($details['output_limit']) ? (int) $details['output_limit'] : (int) $request->max_output_tokens,
        ], JSON_THROW_ON_ERROR);
    }
}
