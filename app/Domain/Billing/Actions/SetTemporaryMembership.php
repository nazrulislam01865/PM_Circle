<?php

namespace App\Domain\Billing\Actions;

use App\Domain\Billing\Queries\MembershipCatalog;
use App\Domain\Billing\Queries\MembershipSettings;
use App\Models\PlanPrice;
use App\Models\User;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

/** Records a non-billed membership grant, never a paid subscription. */
final class SetTemporaryMembership
{
    /** Existing dated grants are independent of permission to issue new grants. */
    public static function honoursExistingGrants(): bool
    {
        return ! (bool) config('pmwaypoint.complimentary_access_suspended', false);
    }

    public static function adminGrantsEnabled(): bool
    {
        return self::honoursExistingGrants() && MembershipSettings::enabled('admin_grants');
    }

    /** Legacy public method: complimentary signup eligibility only. */
    public static function enabled(): bool
    {
        return self::honoursExistingGrants() && MembershipSettings::enabled('signup');
    }

    /** Demo switching is independent from the permission to grant signup access. */
    public static function switchingEnabled(): bool
    {
        return self::honoursExistingGrants() && MembershipSettings::enabled('switching');
    }

    public function execute(User $user, string $code, ?int $months = null, bool $signup = false): void
    {
        $enabled = $signup ? self::enabled() : self::switchingEnabled();
        abort_unless($enabled || ($signup && $code === 'free'), 403);
        // An old globally-enabled demo must not give away a newly published product.
        // Custom plans are acquired through an explicit admin grant or verified payment.
        if (! in_array($code, MembershipCatalog::BUILT_INS, true)) {
            throw ValidationException::withMessages(['plan' => 'The selected membership is unavailable.']);
        }

        if (($signup || $code !== 'free') && ($months === null || $months < 1 || $months > 60)) {
            throw ValidationException::withMessages(['months' => 'Choose an available membership duration.']);
        }

        $completedStep = DB::transaction(function () use ($user, $code, $months, $signup): ?int {
            $enabled = self::honoursExistingGrants() && MembershipSettings::enabled($signup ? 'signup' : 'switching', lock: true);
            abort_unless($enabled || ($signup && $code === 'free'), 403);
            $locked = User::query()->whereKey($user->getKey())->lockForUpdate()->firstOrFail();
            if ($signup && $locked->onboarding_step >= 3) {
                return (int) $locked->onboarding_step; // A retried signup cannot restart the membership clock.
            }
            if ($signup || $code !== 'free') {
                $price = PlanPrice::query()->whereHas('plan', fn ($query) => $query->where('code', $code)->where('active', true)
                    ->when($signup, fn ($plan) => $plan->where('signup_visible', true)))
                    ->when($code !== 'free', fn ($q) => $q->where('amount_minor', '>', 0))
                    ->latestVersion()->where('months', $months)->where('active', true)->orderByDesc('version')->first(['id']);
                if (! $price) {
                    throw ValidationException::withMessages(['months' => 'This plan duration is unavailable.']);
                }
            }

            if ($enabled) {
                $existing = DB::table('temporary_memberships')->where('user_id', $locked->id)->first();
                // Preserve the existing active term on repeated same-plan requests. Only the
                // administrator may adjust it. Switching to a different plan remains opt-in demo behavior.
                $now = now();
                $sameActive = $existing && $existing->plan_code === $code
                    && ($code === 'free' || ($existing->starts_at !== null && $existing->ends_at !== null
                        && $existing->starts_at <= $now->toDateTimeString()
                        && $existing->ends_at > $now->toDateTimeString()));
                if (! $sameActive || $signup) {
                    // Self-service cannot replace a still-active or scheduled staff grant.
                    if ($existing && $existing->ends_at && $existing->ends_at > $now->toDateTimeString()
                        && (! in_array($existing->plan_code, MembershipCatalog::BUILT_INS, true)
                            || DB::table('membership_events')->where('event_key', "complimentary:{$locked->id}:{$existing->revision}")
                                ->whereNotNull('actor_id')->where('actor_id', '!=', $locked->id)->exists())) {
                        throw ValidationException::withMessages(['plan' => 'An administrator assigned your current or scheduled membership. It cannot be replaced through complimentary signup or demo switching.']);
                    }
                    $term = $code === 'free' ? null : $months;
                    $values = [
                        'plan_code' => $code, 'months' => $term,
                        'starts_at' => $term === null ? null : $now,
                        'ends_at' => $term === null ? null : $now->copy()->addMonthsNoOverflow($term),
                        'updated_at' => $now,
                    ];
                    app(MembershipLifecycle::class)->writeComplimentary((int) $locked->id, $existing, $values, (int) $locked->id,
                        $signup ? 'signup' : 'switch', $signup ? 'Member signup.' : 'Member selected a complimentary plan.');
                }
            }
            if ($signup) {
                $locked->update(['onboarding_step' => 3]);

                return (int) $locked->onboarding_step;
            }

            return null;
        }, 3);
        // Keep the authenticated instance aligned with the committed row without a refresh query.
        if ($completedStep !== null) {
            $user->setAttribute('onboarding_step', $completedStep);
            $user->syncOriginalAttribute('onboarding_step');
        }
        app(\App\Domain\Billing\Queries\CurrentMemberPlan::class)->forget((int) $user->getKey());
    }
}
