<?php

namespace App\Domain\AI\Support;

/** Maps provider errors to fixed diagnostic categories without retaining private response text. */
final class ResumeProviderRejection
{
    public static function classify(int $status, mixed $errorCode, mixed $parameter): array
    {
        $health = ProviderHttpFailure::code($status, is_string($errorCode) ? $errorCode : null);
        $category = match (true) {
            $parameter === 'max_output_tokens' => 'output_tokens',
            $parameter === 'reasoning' || $parameter === 'reasoning.effort' => 'reasoning',
            is_string($parameter) && preg_match('/^(?:text\.format|response_format)(?:\.|$)/D', $parameter) === 1 => 'structured_output',
            $parameter === 'model' => 'model',
            default => null,
        };
        $code = match (true) {
            in_array($errorCode, ['content_filter', 'content_policy_violation', 'content_rejected'], true) => 'EXTRACTION_DECLINED',
            $health === 'PROVIDER_INVALID_REQUEST' && $category === 'output_tokens' => 'EXTRACTION_TOKEN_CONFIGURATION_REJECTED',
            $health === 'PROVIDER_INVALID_REQUEST' && $category === 'structured_output' => 'EXTRACTION_SCHEMA_REJECTED',
            $health === 'PROVIDER_INVALID_REQUEST' && $category === 'reasoning' => 'EXTRACTION_REASONING_REJECTED',
            default => $health,
        };
        return ['code' => $code, 'health_code' => $health, 'parameter_category' => $category];
    }
}
