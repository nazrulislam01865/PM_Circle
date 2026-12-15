<?php

namespace Tests\Feature\Billing;

use App\Domain\AI\Services\AiMemberAllowance;
use App\Domain\Billing\Queries\CurrentMemberPlan;
use App\Models\Plan;
use App\Models\User;
use Database\Seeders\PlanSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

final class MembershipHardeningTest extends TestCase
{
    use RefreshDatabase;

    public function test_single_query_preserves_paid_precedence_expiry_and_cancellation_status(): void
    {
        $this->seed(PlanSeeder::class);
        config()->set('pmwaypoint.complimentary_access_suspended', false);
        $member = User::factory()->create();
        $other = User::factory()->create();
        $price = Plan::where('code', 'plus')->firstOrFail()->prices()->where('months', 1)->firstOrFail();
        DB::table('temporary_memberships')->insert([
            'user_id' => $member->id, 'plan_code' => 'pro', 'months' => 2,
            'starts_at' => now()->subDay(), 'ends_at' => now()->addDays(59), 'created_at' => now(), 'updated_at' => now(),
        ]);
        $paid = DB::table('subscriptions')->insertGetId([
            'user_id' => $member->id, 'plan_price_id' => $price->id, 'status' => 'active', 'cancel_at_term_end' => true,
            'starts_at' => now()->subDay(), 'ends_at' => now()->addDays(29), 'created_at' => now(), 'updated_at' => now(),
        ]);
        // Disabling sales must not invalidate a historical price or a valid paid term.
        DB::table('plan_prices')->where('id', $price->id)->update(['active' => false]);
        $resolver = app(CurrentMemberPlan::class);
        DB::enableQueryLog();
        DB::flushQueryLog();
        try {
            $plan = $resolver->fresh($member);
            $this->assertCount(1, DB::getQueryLog());
            $this->assertSame('plus', $plan['code']);
            $this->assertSame('subscription', $plan['source']);
            $this->assertSame('cancel_at_term_end', $plan['status']);
            $this->assertSame(1, $plan['months']);
            $this->assertSame('free', $resolver->fresh($other)['code']);
            $this->assertCount(2, DB::getQueryLog());
        } finally {
            DB::disableQueryLog();
            DB::flushQueryLog();
        }
        DB::table('subscriptions')->where('id', $paid)->update(['ends_at' => now()]);
        $this->assertSame('pro', $resolver->fresh($member)['code']);
        config()->set('pmwaypoint.complimentary_access_suspended', true);
        $this->assertSame('free', $resolver->fresh($member)['code']);
    }

    public function test_free_starter_issuance_rechecks_a_stale_account_under_the_member_lock(): void
    {
        config()->set('pm-ai.enabled', true);
        $member = User::factory()->create();
        DB::table('ai_plan_allowances')->insert([
            'plan_code' => 'free', 'version' => 1, 'monthly_credits' => 80,
            'active_from_utc' => now()->subDay(), 'approved_by' => $member->id,
            'created_at' => now(), 'updated_at' => now(),
        ]);
        DB::table('users')->where('id', $member->id)->update(['status' => 'suspended']);
        app(AiMemberAllowance::class)->sync($member);
        $this->assertDatabaseMissing('ai_credit_grants', ['user_id' => $member->id]);
        DB::table('users')->where('id', $member->id)->update(['status' => 'active']);
        app(AiMemberAllowance::class)->sync($member);
        app(AiMemberAllowance::class)->sync($member);
        $this->assertDatabaseHas('ai_credit_wallets', ['user_id' => $member->id, 'available' => 80, 'reserved' => 0]);
        $this->assertDatabaseCount('ai_credit_grants', 1);
    }
}
