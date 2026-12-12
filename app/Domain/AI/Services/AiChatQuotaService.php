<?php

namespace App\Domain\AI\Services;

use App\Domain\AI\Support\AiFailure;
use App\Models\User;
use App\Domain\Billing\Queries\CurrentMemberPlan;
use Illuminate\Support\Facades\DB;

/** Settles historical quota reservations; new requests use the central wallet and concurrency. */
final class AiChatQuotaService
{
    public function __construct(private readonly CurrentMemberPlan $plans) {}

    public function finish(int $requestId, bool $successful): void
    {
        $rows = DB::table('ai_chat_request_allocations')->where('request_id', $requestId)
            ->orderBy('bucket_id')->lockForUpdate()->get();
        foreach ($rows as $row) {
            if ($row->state !== 'reserved') {
                continue;
            }
            $bucket = DB::table('ai_chat_usage_buckets')->where('id', $row->bucket_id)->lockForUpdate()->first();
            if (! $bucket || $bucket->reserved_count < 1) {
                throw new AiFailure('QUOTA_RECONCILIATION_REQUIRED', 503);
            }
            $counted = $successful && $bucket->window_kind !== 'concurrent';
            DB::table('ai_chat_usage_buckets')->where('id', $bucket->id)->update([
                'completed_count' => $bucket->completed_count + (int) $counted,
                'reserved_count' => $bucket->reserved_count - 1,
                'version' => $bucket->version + 1,
            ]);
            DB::table('ai_chat_request_allocations')->where('id', $row->id)->update([
                'state' => $successful ? 'settled' : 'released',
            ]);
            $this->event($requestId, $bucket->id, $counted ? 'settle' : 'release',
                (int) $counted, -1);
        }
    }

    private function event(int $requestId, int $bucketId, string $kind, int $completed, int $reserved): void
    {
        DB::table('ai_chat_usage_events')->insert([
            'request_id' => $requestId, 'bucket_id' => $bucketId,
            'kind' => $kind, 'completed_delta' => $completed,
            'reserved_delta' => $reserved,
            'event_ref' => "request:{$requestId}:bucket:{$bucketId}:{$kind}", 'created_at' => now(),
        ]);
    }

    /** Compatibility response for existing chat clients; no reply or per-feature token caps. */
    public function summary(User $user, string $feature, ?int $conversationId = null, bool $includeConcurrent = false): array
    {
        $plan = $this->plans->code($user);
        $minimum = AiFeatureCatalog::FEATURES[$feature]['min_plan'] ?? 'staff';
        if (! \App\Domain\Billing\Queries\MemberFeatureAccess::allowsAi($plan, $feature, $minimum)) {
            throw new AiFailure('NOT_ENTITLED', 403);
        }
        if ($conversationId !== null && ! DB::table('ai_conversations')->where('id', $conversationId)
            ->where('user_id', $user->id)->where('status', 'active')
            ->where('feature_scope', app(AiFeatureCatalog::class)->family($feature))->exists()) {
            throw new AiFailure('SUBJECT_NOT_ACCESSIBLE', 404);
        }
        $result = ['enabled' => true, 'shared_assistant_allowance' => true];
        if ($includeConcurrent) {
            $result['concurrent'] = ['used' => 0, 'pending' => AiMemberConcurrency::pending((int) $user->id),
                'limit' => AiMemberConcurrency::limit((int) $user->id, $plan)];
        }

        return $result;
    }
}
