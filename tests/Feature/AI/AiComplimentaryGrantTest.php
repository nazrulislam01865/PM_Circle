<?php

namespace Tests\Feature\AI;

use App\Domain\AI\Services\AiComplimentaryGrantService;
use App\Domain\AI\Services\AiCreditService;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

final class AiComplimentaryGrantTest extends TestCase
{
    use RefreshDatabase;

    private User $member;
    private User $admin;

    protected function setUp(): void
    {
        parent::setUp();
        $this->travelTo(Carbon::parse('2026-12-01 15:00:00', 'UTC'));
        config()->set([
            'pm-ai.enabled' => true,
            'pm-ai.allow_demo_credit_grants' => true,
            'pmwaypoint.self_service_complimentary_access_enabled' => true,
        ]);
        $this->admin = User::factory()->create(['is_admin' => true]);
        $this->member = User::factory()->create(['is_admin' => false, 'onboarding_step' => 3]);
        $this->membership($this->member);
        $this->allowance('pro', 10000, 1);
        $this->allowance('plus', 5000, 1);
    }

    private function membership(User $user, string $plan = 'pro', ?\Carbon\CarbonInterface $end = null): void
    {
        $months = $plan === 'free' ? null : ($end ? 1 : 3);
        $start = $plan === 'free' ? null : ($end ? $end->copy()->subMonthNoOverflow() : now()->subDay());
        $end = $plan === 'free' ? null : ($end ?? $start->copy()->addMonthsNoOverflow(3));
        DB::table('temporary_memberships')->insert([
            'user_id' => $user->id, 'plan_code' => $plan,
            'months' => $months,
            'starts_at' => $start,
            'ends_at' => $end, 'created_at' => now(), 'updated_at' => now(),
        ]);
    }

    private function allowance(string $plan, int $amount, int $version): void
    {
        DB::table('ai_plan_allowances')->insert([
            'plan_code' => $plan, 'version' => $version, 'monthly_credits' => $amount,
            'active_from_utc' => now(), 'approved_by' => $this->admin->id,
            'created_at' => now(), 'updated_at' => now(),
        ]);
    }

    public function test_all_eligible_plus_and_pro_members_receive_one_audited_grant_and_renew_next_month(): void
    {
        $other = User::factory()->create(['is_admin' => false]);
        $this->membership($other, 'plus');
        $service = app(AiComplimentaryGrantService::class);
        $this->assertSame(2, $service->grantDueCycles());
        $this->assertSame(0, $service->grantDueCycles());
        $this->assertDatabaseHas('ai_credit_wallets', ['user_id' => $this->member->id, 'available' => 10000, 'reserved' => 0]);
        $this->assertDatabaseHas('ai_credit_grants', [
            'user_id' => $this->member->id, 'source' => 'complimentary_cycle',
            'source_ref' => 'complimentary:'.$this->member->id.':2026-12',
            'total' => 10000, 'expires_at' => '2026-12-31 18:00:00',
        ]);
        $this->assertDatabaseHas('ai_credit_ledger', ['user_id' => $this->member->id, 'kind' => 'grant', 'available_delta' => 10000]);
        $this->assertDatabaseHas('ai_audit_events', ['action' => 'credits.complimentary_cycle', 'subject_type' => 'ai_credit_grants']);
        $this->assertDatabaseHas('ai_credit_wallets', ['user_id' => $other->id, 'available' => 5000, 'reserved' => 0]);
        $this->assertDatabaseCount('ai_credit_grants', 2);
        $this->assertDatabaseCount('subscriptions', 0);
        $this->allowance('pro', 12000, 2);
        $this->assertSame(1, $service->grantDueCycles());
        $this->assertSame(0, $service->grantDueCycles());
        $this->assertDatabaseHas('ai_credit_wallets', ['user_id' => $this->member->id, 'available' => 12000]);
        $this->travelTo(Carbon::parse('2026-12-31 18:00:01', 'UTC'));
        app(AiCreditService::class)->expire();
        $this->assertSame(2, $service->grantDueCycles());
        $this->assertDatabaseHas('ai_credit_wallets', ['user_id' => $this->member->id, 'available' => 12000]);
        $this->assertDatabaseHas('ai_credit_wallets', ['user_id' => $other->id, 'available' => 5000]);
        $this->assertDatabaseCount('ai_credit_grants', 5);
    }

    public function test_fully_funded_members_are_skipped_without_per_member_queries(): void
    {
        $service = app(AiComplimentaryGrantService::class);
        $this->assertSame(1, $service->grantDueCycles());
        DB::enableQueryLog();
        DB::flushQueryLog();
        try {
            $this->assertSame(0, $service->grantDueCycles());
            // One current allowance query and one empty candidate scan; no member or wallet locks.
            $this->assertCount(2, DB::getQueryLog());
        } finally {
            DB::disableQueryLog();
            DB::flushQueryLog();
        }
    }

    public function test_no_grant_when_existing_access_flags_are_disabled(): void
    {
        $service = app(AiComplimentaryGrantService::class);
        foreach (['pm-ai.enabled', 'pm-ai.allow_demo_credit_grants'] as $flag) {
            config()->set('pmwaypoint.temporary_paid_access_enabled', false);
            config()->set($flag, false);
            $this->assertSame(0, $service->grantDueCycles());
            config()->set($flag, true);
        }
        config()->set('pmwaypoint.complimentary_access_suspended', true);
        $this->assertSame(0, $service->grantDueCycles());
        $this->assertDatabaseCount('ai_credit_grants', 0);
        config()->set('pmwaypoint.complimentary_access_suspended', false);
        config()->set('pmwaypoint.self_service_complimentary_access_enabled', false);
        config()->set('pmwaypoint.self_service_complimentary_switching_enabled', false);
        $this->assertSame(1, $service->grantDueCycles());
        $this->assertSame(0, $service->grantDueCycles());
    }

    public function test_free_expired_inactive_unverified_and_admin_members_are_skipped(): void
    {
        $expired = User::factory()->create(['is_admin' => false]);
        $this->membership($expired, 'pro', now()->subSecond());
        $unverified = User::factory()->unverified()->create(['is_admin' => false]);
        $this->membership($unverified);
        $this->membership($this->admin);
        $inactive = User::factory()->create(['is_admin' => false, 'status' => 'inactive']);
        $this->membership($inactive);
        $free = User::factory()->create(['is_admin' => false]);
        $this->membership($free, 'free');
        $this->assertSame(1, app(AiComplimentaryGrantService::class)->grantDueCycles());
        foreach ([$expired, $unverified, $this->admin, $inactive, $free] as $excluded) {
            $this->assertDatabaseMissing('ai_credit_grants', ['user_id' => $excluded->id]);
        }
        $this->assertDatabaseCount('ai_credit_grants', 1);
    }

    public function test_dated_membership_caps_credit_expiry_and_plan_switch_cannot_issue_twice(): void
    {
        DB::table('temporary_memberships')->where('user_id', $this->member->id)->update([
            'months' => 1, 'starts_at' => now()->subDays(25), 'ends_at' => now()->addDays(5),
        ]);
        $service = app(AiComplimentaryGrantService::class);
        $this->assertSame(1, $service->grantDueCycles());
        $this->assertDatabaseHas('ai_credit_grants', ['user_id' => $this->member->id, 'expires_at' => now()->addDays(5)->toDateTimeString()]);
        DB::table('temporary_memberships')->where('user_id', $this->member->id)->update(['plan_code' => 'plus']);
        $this->assertSame(0, $service->grantDueCycles());
        $this->assertDatabaseCount('ai_credit_grants', 1);
    }

    public function test_existing_manual_monthly_reference_prevents_duplicate_allocation(): void
    {
        app(AiCreditService::class)->grant($this->member->id, 'admin_adjustment',
            'complimentary:'.$this->member->id.':2026-12', 10000, now()->addWeek());
        $this->assertSame(0, app(AiComplimentaryGrantService::class)->grantDueCycles());
        $this->assertDatabaseCount('ai_credit_grants', 1);
    }

    public function test_paid_subscription_is_not_granted_complimentary_credits(): void
    {
        $plan = DB::table('plans')->insertGetId(['code' => 'pro', 'name' => 'Pro', 'active' => true, 'created_at' => now(), 'updated_at' => now()]);
        $price = DB::table('plan_prices')->insertGetId([
            'plan_id' => $plan, 'months' => 1, 'amount_minor' => 1000, 'currency' => 'BDT',
            'version' => 1, 'active' => true, 'created_at' => now(), 'updated_at' => now(),
        ]);
        DB::table('subscriptions')->insert([
            'user_id' => $this->member->id, 'plan_price_id' => $price, 'status' => 'active',
            'starts_at' => now()->subDay(), 'ends_at' => now()->addMonth(), 'created_at' => now(), 'updated_at' => now(),
        ]);
        $this->assertSame(0, app(AiComplimentaryGrantService::class)->grantDueCycles());
        $this->assertDatabaseCount('ai_credit_grants', 0);
    }

    public function test_legacy_free_subscription_does_not_block_an_eligible_complimentary_cycle(): void
    {
        $this->seed(\Database\Seeders\PlanSeeder::class);
        $price = \App\Models\Plan::where('code', 'free')->firstOrFail()->prices()->where('months', 1)->firstOrFail();
        DB::table('subscriptions')->insert([
            'user_id' => $this->member->id, 'plan_price_id' => $price->id, 'status' => 'active',
            'starts_at' => now()->subDay(), 'ends_at' => now()->addDays(29), 'created_at' => now(), 'updated_at' => now(),
        ]);
        $this->assertSame('complimentary', app(\App\Domain\Billing\Queries\CurrentMemberPlan::class)->fresh($this->member)['source']);
        $this->assertSame(1, app(AiComplimentaryGrantService::class)->grantDueCycles());
        $this->assertSame(0, app(AiComplimentaryGrantService::class)->grantDueCycles());
        $this->assertDatabaseHas('ai_credit_wallets', ['user_id' => $this->member->id, 'available' => 10000, 'reserved' => 0]);
    }

    public function test_cli_rejects_invalid_id_and_skips_unknown_member(): void
    {
        $this->artisan('ai:grant-complimentary', ['--user' => 'invalid'])->assertExitCode(1);
        $this->artisan('ai:grant-complimentary', ['--user' => 999999])->expectsOutput('New complimentary cycle grants: 0')->assertExitCode(0);
        $this->assertDatabaseCount('ai_credit_grants', 0);
    }

    public function test_cli_grants_only_the_requested_eligible_member(): void
    {
        $other = User::factory()->create(['is_admin' => false]);
        $this->membership($other, 'plus');
        $this->artisan('ai:grant-complimentary', ['--user' => $this->member->id])->expectsOutput('New complimentary cycle grants: 1')->assertExitCode(0);
        $this->assertDatabaseMissing('ai_credit_grants', ['user_id' => $other->id]);
        $this->artisan('ai:grant-complimentary', ['--user' => $this->member->id])->expectsOutput('New complimentary cycle grants: 0')->assertExitCode(0);
        $this->assertDatabaseCount('ai_credit_grants', 1);
        $this->artisan('ai:grant-complimentary')->expectsOutput('New complimentary cycle grants: 1')->assertExitCode(0);
        $this->assertDatabaseHas('ai_credit_grants', ['user_id' => $other->id, 'total' => 5000]);
    }

    public function test_new_eligible_member_is_granted_without_configuration_changes(): void
    {
        $service = app(AiComplimentaryGrantService::class);
        $this->assertSame(1, $service->grantDueCycles());
        $new = User::factory()->create(['is_admin' => false]);
        $this->membership($new, 'plus');
        $this->assertSame(1, $service->grantDueCycles());
        $this->assertDatabaseHas('ai_credit_wallets', ['user_id' => $new->id, 'available' => 5000]);
        $this->assertSame(0, $service->grantDueCycles());
    }

    public function test_missing_zero_and_future_dated_allowances_do_not_issue_unapproved_credits(): void
    {
        $plus = User::factory()->create(['is_admin' => false]);
        $this->membership($plus, 'plus');
        DB::table('ai_plan_allowances')->where('plan_code', 'plus')->delete();
        $this->allowance('pro', 0, 2);
        $this->allowance('plus', 9000, 2);
        DB::table('ai_plan_allowances')->where('plan_code', 'plus')->update(['active_from_utc' => now()->addDay()]);
        $this->assertSame(0, app(AiComplimentaryGrantService::class)->grantDueCycles());
        $this->assertDatabaseCount('ai_credit_grants', 0);
    }
}
