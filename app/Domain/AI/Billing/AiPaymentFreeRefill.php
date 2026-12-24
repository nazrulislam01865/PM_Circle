<?php

namespace App\Domain\AI\Billing;

use App\Domain\AI\Services\AiCreditService;
use App\Domain\AI\Support\AiFailure;
use App\Domain\Billing\Queries\CurrentMemberPlan;
use App\Domain\Billing\Queries\ModuleAccess;
use App\Models\User;
use Illuminate\Database\Query\Builder;
use Illuminate\Support\Facades\DB;

/** Temporary complimentary issuance, deliberately separate from verified payment orders. */
final class AiPaymentFreeRefill
{
    public const PROVIDERS = ['bkash', 'sslcommerz'];

    private const SOURCE = 'payment_free_refill';

    public function __construct(private readonly AiCreditService $credits) {}

    public static function enabled(): bool
    {
        return ! \App\Domain\Billing\Policies\FreeRelease::active() && (bool) config('pm-ai.enabled') && (bool) config('pm-ai.payment_free_refills');
    }

    public static function packages(): Builder
    {
        return DB::table('ai_credit_packages')->where('active', true)
            ->where('currency', 'BDT')->whereBetween('credits', [1, 1000000])
            ->whereBetween('price_minor', [1, 100000000])
            ->where(fn ($query) => $query->whereNull('expires_after_days')
                ->orWhereBetween('expires_after_days', [1, 3650]));
    }

    public function remaining(int $userId): int
    {
        $used = DB::table('ai_credit_grants')->where('user_id', $userId)
            ->where('source', self::SOURCE)->where('created_at', '>=', now('Asia/Dhaka')->startOfDay()->utc())->count();

        return max(0, (int) config('pm-ai.payment_free_refills_daily_limit') - $used);
    }

    public function redeem(User $user, int $packageId, string $key, string $provider): array
    {
        if (! self::enabled()) {
            throw new AiFailure('REFILL_MODE_DISABLED', 503);
        }

        if (! in_array($provider, self::PROVIDERS, true)) {
            throw new AiFailure('PAYMENT_METHOD_NOT_AVAILABLE', 422);
        }

        return DB::transaction(function () use ($user, $packageId, $key, $provider): array {
            // Serialize eligibility, daily limits and retries per member, as in verified checkout.
            $member = User::query()->whereKey($user->id)->lockForUpdate()->firstOrFail();
            if ($member->is_admin || $member->status !== 'active' || ! $member->email_verified_at
                || $member->onboarding_step < 3) {
                throw new AiFailure('NOT_ENTITLED', 403);
            }
            $prefix = 'package:'.$packageId.':provider:'.$provider.':price:';
            $previous = DB::table('ai_credit_grants')->where('user_id', $member->id)
                ->where('source', self::SOURCE)->where('source_ref', 'like', '%:request:'.$key)->first();
            if ($previous) {
                // Keep previous no-payment grants replayable; new purchases bind the chosen method.
                $legacy = 'package:'.$packageId.':request:'.$key;
                if ($previous->source_ref !== $legacy && ! str_starts_with($previous->source_ref, $prefix)) {
                    throw new AiFailure('IDEMPOTENCY_KEY_REUSED', 409);
                }
                // Replaying a committed grant does not issue any additional credits.
                return $this->result((int) $member->id, $previous, false);
            }
            if (! ModuleAccess::refill(app(CurrentMemberPlan::class)->details($member))) {
                throw new AiFailure('NOT_ENTITLED', 403);
            }
            if ($this->remaining((int) $member->id) < 1) {
                throw new AiFailure('REFILL_DAILY_LIMIT', 429);
            }
            $pack = self::packages()->where('id', $packageId)->lockForUpdate()->first();
            if (! $pack) {
                throw new AiFailure('PACKAGE_NOT_AVAILABLE', 404);
            }
            $reference = $prefix.$pack->price_minor.':request:'.$key;
            $expires = $pack->expires_after_days === null ? null : now()->addDays((int) $pack->expires_after_days);
            $created = $this->credits->grant((int) $member->id, self::SOURCE, $reference, (int) $pack->credits, $expires);
            $grant = DB::table('ai_credit_grants')->where('user_id', $member->id)
                ->where('source', self::SOURCE)->where('source_ref', $reference)->first();

            return $this->result((int) $member->id, $grant, $created);
        }, 3);
    }

    private function result(int $userId, object $grant, bool $created): array
    {
        preg_match('/^package:\d+:provider:(bkash|sslcommerz):price:(\d+):request:/', $grant->source_ref, $payment);

        return ['status' => 'granted', 'payment_status' => 'simulated_paid',
            'provider' => $payment[1] ?? null, 'amount_minor' => isset($payment[2]) ? (int) $payment[2] : null,
            'currency' => 'BDT', 'created' => $created, 'grant_id' => (int) $grant->id,
            'credits' => (int) $grant->total, 'expires_at' => $grant->expires_at,
            'remaining_refills' => $this->remaining($userId)];
    }
}
