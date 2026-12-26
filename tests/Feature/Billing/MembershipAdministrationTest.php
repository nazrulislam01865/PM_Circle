<?php

namespace Tests\Feature\Billing;

use App\Domain\AI\Services\AiAllowancePolicy;
use App\Domain\Billing\Actions\SetTemporaryMembership;
use App\Domain\Billing\Queries\CurrentMemberPlan;
use App\Domain\Billing\Queries\MembershipDirectory;
use App\Domain\Billing\Queries\ModuleAccess;
use App\Domain\Billing\Queries\ModuleAccessHistory;
use App\Models\AdminRole;
use App\Models\Plan;
use App\Models\User;
use Database\Seeders\PlanSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Inertia\Testing\AssertableInertia as Assert;
use Tests\TestCase;

final class MembershipAdministrationTest extends TestCase
{
    use RefreshDatabase;

    private function member(array $attributes = []): User
    {
        return User::factory()->create(array_replace(['onboarding_step' => 3, 'status' => 'active', 'email_verified_at' => now()], $attributes));
    }

    private function complimentary(User $member): void
    {
        DB::table('temporary_memberships')->insert(['user_id' => $member->id, 'plan_code' => 'pro', 'months' => 1,
            'starts_at' => now()->subDays(25), 'ends_at' => now()->addDays(5), 'created_at' => now(), 'updated_at' => now()]);
    }

    public function test_directory_matches_resolver_and_overview_uses_one_aggregate(): void
    {
        $this->withoutVite();
        $this->seed(PlanSeeder::class);
        config()->set('pmwaypoint.complimentary_access_suspended', false);
        $paid = $this->member();
        $complimentary = $this->member();
        $free = $this->member();
        $admin = $this->member(['is_admin' => true]);
        $this->complimentary($paid);
        $this->complimentary($complimentary);
        $price = Plan::where('code', 'plus')->firstOrFail()->prices()->where('months', 1)->firstOrFail();
        foreach ([$paid, $free] as $user) {
            DB::table('subscriptions')->insert(['user_id' => $user->id, 'plan_price_id' => $price->id, 'status' => 'active',
                'starts_at' => $user->is($paid) ? now()->subDay() : now()->addDay(), 'ends_at' => now()->addMonth(), 'created_at' => now(), 'updated_at' => now()]);
        }
        DB::enableQueryLog();
        DB::flushQueryLog();
        $metrics = app(MembershipDirectory::class)->overview();
        $this->assertCount(1, DB::getQueryLog());
        DB::disableQueryLog();
        $this->assertSame(['free' => 1, 'plus' => 1, 'pro' => 1], $metrics['plans']);
        $this->assertSame(1, $metrics['expiring']);
        foreach ([$paid, $complimentary, $free] as $member) {
            $row = MembershipDirectory::members($member->id)->first();
            $resolved = app(CurrentMemberPlan::class)->fresh($member);
            $this->assertSame($resolved['code'], $row->effective_plan);
            $this->assertSame($resolved['source'], $row->effective_source);
        }
        $this->actingAs($admin)->get('/pmwayadmin/membership-overview')->assertOk()->assertInertia(fn (Assert $page) => $page
            ->component('admin/MembershipOverview')->where('metrics.total', 3));
    }

    public function test_settings_have_independent_revision_and_do_not_revoke_existing_terms(): void
    {
        $this->withoutVite();
        config()->set('pmwaypoint.complimentary_access_suspended', false);
        $member = $this->member();
        $this->complimentary($member);
        $role = AdminRole::create(['name' => 'Membership read only', 'level' => 10, 'permissions' => ['membership.view']]);
        $staff = $this->member(['is_admin' => true, 'admin_role_id' => $role->id]);
        $this->actingAs($staff)->get('/pmwayadmin/membership-overview')->assertOk()->assertInertia(fn (Assert $page) => $page->where('payments', null));
        $this->getJson('/pmwayadmin/membership-payments')->assertForbidden();
        $this->getJson('/pmwayadmin/membership-settings')->assertForbidden();
        $this->putJson('/pmwayadmin/membership-settings', [])->assertForbidden();
        $admin = $this->member(['is_admin' => true]);
        $settings = ['revision' => 0, 'signup' => false, 'switching' => false, 'admin_grants' => false, 'notifications' => false];
        $this->actingAs($admin)->put('/pmwayadmin/membership-settings', $settings)->assertRedirect()->assertSessionHasNoErrors();
        $this->assertDatabaseHas('membership_module_access', ['id' => 1, 'settings_revision' => 1, 'revision' => 0]);
        $this->putJson('/pmwayadmin/membership-settings', $settings)->assertUnprocessable()->assertJsonValidationErrors('revision');
        $this->assertFalse(SetTemporaryMembership::enabled());
        $this->assertFalse(SetTemporaryMembership::switchingEnabled());
        $this->assertSame('pro', app(CurrentMemberPlan::class)->fresh($member)['code']);
    }

    public function test_access_drafts_and_restore_create_only_new_publication_history(): void
    {
        $this->withoutVite();
        $admin = $this->member(['is_admin' => true]);
        $matrix = ModuleAccess::baseline();
        $matrix['interview'][0] = [0];
        $payload = ['allowance_revision' => AiAllowancePolicy::revision(AiAllowancePolicy::current()), 'revision' => 0, 'action' => 'draft', 'matrix' => $matrix];
        $this->actingAs($admin)->put('/pmwayadmin/module-access', $payload)->assertRedirect()->assertSessionHasNoErrors();
        $this->assertDatabaseCount('membership_access_revisions', 0);
        $this->assertNull(DB::table('membership_module_access')->where('id', 1)->value('published'));
        $this->put('/pmwayadmin/module-access', array_replace($payload, ['action' => 'publish', 'revision' => 1]))->assertRedirect()->assertSessionHasNoErrors();
        $original = DB::table('membership_access_revisions')->where('revision', 2)->value('snapshot');
        $snapshot = json_decode($original, true, 512, JSON_THROW_ON_ERROR);
        $this->assertIsString($snapshot['interview'][0][0]);
        $restored = ModuleAccessHistory::restore($snapshot);
        $this->assertSame([0], $restored['interview'][0]);
        $matrix['interview'][0] = [];
        $this->put('/pmwayadmin/module-access', array_replace($payload, ['action' => 'publish', 'revision' => 2, 'matrix' => $matrix]))->assertRedirect()->assertSessionHasNoErrors();
        $this->put('/pmwayadmin/module-access', array_replace($payload, ['action' => 'publish', 'revision' => 3, 'matrix' => $restored]))->assertRedirect()->assertSessionHasNoErrors();
        $this->assertDatabaseCount('membership_access_revisions', 3);
        $this->assertSame($original, DB::table('membership_access_revisions')->where('revision', 2)->value('snapshot'));
    }

    public function test_payment_review_is_paginated_and_excludes_unverified_and_reversed_revenue(): void
    {
        $this->withoutVite();
        $admin = $this->member(['is_admin' => true]);
        $member = $this->member();
        $rows = [];
        for ($i = 0; $i < 26; $i++) {
            $rows[] = ['uuid' => (string) Str::uuid(), 'user_id' => $member->id, 'idempotency_key' => (string) Str::uuid(),
                'product_type' => 'membership', 'product_id' => 1, 'product_snapshot' => '{}', 'amount_minor' => 1000, 'currency' => 'BDT',
                'provider' => 'bkash', 'status' => $i === 0 ? 'paid' : ($i === 1 ? 'refunded' : 'fulfillment_review'),
                'verified_at' => $i < 2 ? now() : null, 'reversed_at' => $i === 1 ? now() : null,
                'checkout_url_encrypted' => 'private', 'expires_at' => now()->addDay(), 'created_at' => now(), 'updated_at' => now()];
        }
        DB::table('payment_orders')->insert($rows);
        $this->actingAs($admin)->get('/pmwayadmin/membership-overview')->assertInertia(fn (Assert $page) => $page
            ->where('payments.netMinor', 1000)->where('payments.reviewCount', 24));
        $cursor = null;
        $firstIds = DB::table('payment_orders')->orderByDesc('id')->limit(25)->pluck('id')->map(fn ($id) => (int) $id)->all();
        $lastId = (int) DB::table('payment_orders')->min('id');
        $this->get('/pmwayadmin/membership-payments')->assertOk()->assertInertia(function (Assert $page) use (&$cursor, $firstIds) {
            $page->component('admin/MembershipPayments')->has('orders', 25)->missing('orders.0.checkout_url_encrypted')
                ->where('orders.0.id', $firstIds[0])->where('orders.24.id', $firstIds[24])->where('previousCursor', null);
            $page->where('nextCursor', function ($value) use (&$cursor) { $cursor = $value; return is_string($value); });
        });
        $this->assertNotEmpty($cursor);
        $previous = null;
        $this->get('/pmwayadmin/membership-payments?'.http_build_query(['cursor' => $cursor]))->assertOk()->assertInertia(function (Assert $page) use (&$previous, $lastId) {
            $page->has('orders', 1)->where('orders.0.id', $lastId)->where('nextCursor', null);
            $page->where('previousCursor', function ($value) use (&$previous) { $previous = $value; return is_string($value); });
        });
        $this->get('/pmwayadmin/membership-payments?'.http_build_query(['cursor' => $previous]))->assertOk()->assertInertia(fn (Assert $page) => $page
            ->has('orders', 25)->where('orders.0.id', $firstIds[0])->where('orders.24.id', $firstIds[24]));
        $this->get('/pmwayadmin/membership-payments?status=paid')->assertOk()->assertInertia(fn (Assert $page) => $page
            ->has('orders', 1)->where('orders.0.id', $lastId)->where('nextCursor', null));
    }
}
