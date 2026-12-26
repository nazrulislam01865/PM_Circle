<?php

namespace Tests\Feature\Billing;

use App\Domain\AI\Services\AiCreditService;
use App\Domain\Billing\Queries\CurrentMemberPlan;
use App\Domain\Billing\Services\MembershipNotices;
use App\Models\User;
use Database\Seeders\PlanSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Tests\TestCase;

final class MembershipLifecycleTest extends TestCase
{
    use RefreshDatabase;

    public function test_grant_extend_revoke_reconciles_only_membership_credits_and_rejects_stale_writes(): void
    {
        $this->withoutVite();
        $this->seed(PlanSeeder::class);
        config(['pmwaypoint.membership_notifications_enabled' => false, 'pmwaypoint.admin_complimentary_grants_enabled' => true,
            'pmwaypoint.complimentary_access_suspended' => false]);
        $this->travelTo(Carbon::parse('2026-12-03 10:00:00', 'UTC'));
        $member = User::factory()->create(['onboarding_step' => 3]);
        $admin = User::factory()->create(['is_admin' => true]);
        $endpoint = '/pmwayadmin/membership-validity/members/'.$member->id;
        $grant = ['action' => 'grant', 'plan' => 'plus', 'months' => 1, 'expected_revision' => -1, 'reason' => 'Approved grant'];
        $this->actingAs($member)->put($endpoint, $grant)->assertForbidden();
        $this->actingAs($admin)->put($endpoint, $grant)->assertRedirect()->assertSessionHasNoErrors();
        $this->put($endpoint, $grant)->assertSessionHasErrors('months');
        $this->assertSame('plus', app(CurrentMemberPlan::class)->code($member));
        $this->assertDatabaseHas('membership_events', ['user_id' => $member->id, 'actor_id' => $admin->id, 'action' => 'grant']);
        // Shorten the term to a date in this cycle, then extend it to the normal cycle boundary.
        $this->travelTo(Carbon::parse('2026-12-15 10:00:00', 'UTC'));
        DB::table('temporary_memberships')->where('user_id', $member->id)->update(['starts_at' => '2026-11-20 10:00:00', 'ends_at' => '2026-12-20 10:00:00']);
        $credits = app(AiCreditService::class);
        $ref = 'complimentary:'.$member->id.':2026-12';
        $credits->grant($member->id, 'complimentary_cycle', $ref, 100, Carbon::parse('2026-12-20 10:00:00', 'UTC'));
        $credits->grant($member->id, 'paid_package', 'test-purchased', 50);
        $this->put($endpoint, ['action' => 'adjust', 'months' => 1, 'restart' => false, 'extend' => true, 'expected_revision' => 1, 'reason' => 'Extension'])->assertRedirect()->assertSessionHasNoErrors();
        $this->assertDatabaseHas('ai_credit_grants', ['user_id' => $member->id, 'source_ref' => $ref, 'expires_at' => '2026-12-31 18:00:00', 'available' => 100]);
        $this->assertDatabaseCount('ai_credit_grants', 2);
        $requestId = DB::table('ai_requests')->insertGetId(['user_id' => $member->id, 'request_uuid' => (string) Str::uuid(),
            'feature_code' => 'pmp_explain', 'model' => 'test-model', 'payload_encrypted' => 'test', 'status' => 'queued', 'created_at' => now(), 'updated_at' => now()]);
        DB::transaction(fn () => $credits->reserve($member->id, $requestId, 30));
        $this->put($endpoint, ['action' => 'revoke', 'expected_revision' => 2, 'reason' => 'Grant ended'])->assertRedirect()->assertSessionHasNoErrors();
        $this->assertSame('free', app(CurrentMemberPlan::class)->code($member));
        $this->assertSame(50, $credits->balance($member->id)['available']);
        DB::transaction(fn () => $credits->finish($member->id, $requestId, 0));
        $this->assertDatabaseHas('ai_credit_grants', ['source_ref' => $ref, 'available' => 0, 'reserved' => 0, 'expired' => 100]);
        $this->assertSame(50, $credits->balance($member->id)['available']);
        $this->assertDatabaseHas('ai_credit_wallets', ['user_id' => $member->id, 'available' => 50, 'reserved' => 0]);
        $this->assertDatabaseCount('membership_events', 3);
        $this->assertDatabaseCount('subscriptions', 0);
    }

    public function test_reminders_are_deduplicated_and_do_not_change_entitlements(): void
    {
        config(['pmwaypoint.membership_notifications_enabled' => true, 'pmwaypoint.complimentary_access_suspended' => false]);
        $this->travelTo(Carbon::parse('2026-12-15 03:00:00', 'UTC'));
        $member = User::factory()->create(['status' => 'active', 'onboarding_step' => 3]);
        DB::table('temporary_memberships')->insert(['user_id' => $member->id, 'plan_code' => 'pro', 'months' => 1,
            'starts_at' => now()->subDays(23), 'ends_at' => now()->addDays(7), 'created_at' => now(), 'updated_at' => now()]);
        app(MembershipNotices::class)->run();
        app(MembershipNotices::class)->run();
        $this->assertSame(1, DB::table('notifications')->where('notifiable_id', $member->id)->where('type', 'membership')->count());
        $this->assertSame('pro', app(CurrentMemberPlan::class)->code($member));
        $this->travel(7)->days();
        app(MembershipNotices::class)->run();
        $this->assertSame('free', app(CurrentMemberPlan::class)->code($member));
        $this->assertSame(2, DB::table('notifications')->where('notifiable_id', $member->id)->where('type', 'membership')->count());
    }
}
