<?php

namespace App\Domain\AI\Services;

use Illuminate\Database\QueryException;
use Illuminate\Support\Facades\DB;

/** Exact-byte duplicate protection for newly returned valid editorial covers. */
final class EditorialCoverFingerprint
{
    /**
     * Claim once across the Daily Challenge and Newsroom workflows. The hash
     * is retained even when later storage/attachment fails, since the valid
     * paid provider output has already been seen. No old media is read.
     */
    public static function claim(string $bytes, int $requestId): bool
    {
        return DB::table('editorial_cover_fingerprints')->insertOrIgnore([
            'sha256' => hash('sha256', $bytes),
            'first_request_id' => $requestId,
            'created_at' => now(),
        ]) === 1;
    }

    /** Fail closed without treating a known paid provider response as unbilled. */
    public static function errorFor(string $bytes, int $requestId): ?string
    {
        try {
            return self::claim($bytes, $requestId) ? null : 'DUPLICATE_COVER_IMAGE';
        } catch (QueryException) {
            return 'IMAGE_FINGERPRINT_UNAVAILABLE';
        }
    }
}
