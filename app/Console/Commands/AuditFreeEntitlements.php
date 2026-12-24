<?php

namespace App\Console\Commands;

use App\Domain\Billing\Queries\CurrentMemberPlan;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\DB;

/** Read-only rollout inventory. No names, emails, record IDs or credential data. */
final class AuditFreeEntitlements extends Command
{
    protected $signature = 'membership:audit-free';
    protected $description = 'Check Free catalog and count intrinsic-Free, protected member terms and staff; never write.';

    public function handle(): int
    {
        $catalog = DB::table('plans')->where('code', 'free')->first(['id', 'active', 'signup_visible']);
        $term = $catalog ? DB::table('plan_prices')->where('plan_id', $catalog->id)
            ->where('months', 1)->orderByDesc('version')->first(['active', 'amount_minor']) : null;
        $usable = $catalog && $catalog->active && $catalog->signup_visible && $term && $term->active && (int) $term->amount_minor === 0;
        $eligible = DB::table('users')->where('is_admin', false)->where('status', 'active')
            ->whereNotNull('email_verified_at')->where('onboarding_step', '>=', 3);
        $preserved = (clone $eligible)->where(function ($query) {
            $query->whereIn('id', CurrentMemberPlan::activePaidTerms()->select('subscriptions.user_id'))
                ->orWhereIn('id', CurrentMemberPlan::activeComplimentaryGrants()->select('temporary_memberships.user_id'));
        })->count();
        $this->table(['Read-only check', 'Result'], [
            ['Free catalog / zero-price term', $usable ? 'OK' : 'Review required'],
            ['Staff (excluded)', DB::table('users')->where('is_admin', true)->count()],
            ['Active paid or dated grant (protected)', $preserved],
            ['Eligible members without a paid/grant term (intrinsically Free)', $eligible->count() - $preserved],
        ]);
        return $usable ? self::SUCCESS : self::FAILURE;
    }
}
