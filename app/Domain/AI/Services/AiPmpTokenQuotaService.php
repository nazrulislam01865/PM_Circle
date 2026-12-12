<?php

namespace App\Domain\AI\Services;

use App\Domain\AI\Support\AiFailure;
use Illuminate\Support\Facades\DB;

/** Settle historical PMP token holds only. New requests use the shared wallet. */
final class AiPmpTokenQuotaService
{
    public function finish(int $requestId, ?int $actualTokens): void
    {
        $hold = DB::table('ai_pmp_token_allocations')->where('request_id', $requestId)
            ->lockForUpdate()->first();
        if (! $hold || $hold->state !== 'reserved') {
            return;
        }
        $bucket = DB::table('ai_chat_usage_buckets')->where('id', $hold->bucket_id)
            ->lockForUpdate()->first();
        if (! $bucket || (int) $bucket->reserved_tokens < (int) $hold->reserved_tokens) {
            throw new AiFailure('TOKEN_RECONCILIATION_REQUIRED', 503);
        }
        $actual = max(0, $actualTokens ?? 0);
        DB::table('ai_chat_usage_buckets')->where('id', $bucket->id)->update([
            'reserved_tokens' => (int) $bucket->reserved_tokens - (int) $hold->reserved_tokens,
            'used_tokens' => (int) $bucket->used_tokens + $actual,
            'version' => (int) $bucket->version + 1,
        ]);
        DB::table('ai_pmp_token_allocations')->where('request_id', $requestId)->update([
            'actual_tokens' => $actual, 'state' => $actualTokens === null ? 'released' : 'settled',
            'updated_at' => now(),
        ]);
        $this->event($requestId, (int) $bucket->id, $actualTokens === null ? 'release' : 'settle',
            -(int) $hold->reserved_tokens, $actual);
    }

    private function event(int $requestId, int $bucketId, string $kind, int $reserved, int $used): void
    {
        DB::table('ai_pmp_token_events')->insert([
            'request_id' => $requestId, 'bucket_id' => $bucketId,
            'kind' => $kind, 'reserved_delta' => $reserved,
            'used_delta' => $used, 'created_at' => now(),
        ]);
    }
}
