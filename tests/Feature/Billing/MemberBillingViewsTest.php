<?php

namespace Tests\Feature\Billing;

use App\Models\User;
use Database\Seeders\PlanSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Inertia\Testing\AssertableInertia as Assert;
use Tests\TestCase;

final class MemberBillingViewsTest extends TestCase
{
    use RefreshDatabase;

    public function test_member_checkout_review_reads_catalog_without_changing_orders_or_access(): void
    {
        $this->withoutVite();
        $this->seed(PlanSeeder::class);
        config(['payments.enabled' => false]);
        $user = User::factory()->create(['onboarding_step' => 3]);
        $this->actingAs($user)->get(route('membership.index', ['view' => 'checkout', 'plan' => 'plus', 'months' => 1]))
            ->assertOk()->assertInertia(fn (Assert $p) => $p->component('billing/MemberBilling')
                ->where('view', 'checkout')->where('selectedPlan.code', 'plus')->has('selectedPlan.prices.0')
                ->where('checkoutConfigured', false)->etc());
        $this->get(route('membership.index', ['view' => 'checkout', 'plan' => 'unknown']))
            ->assertOk()->assertInertia(fn (Assert $p) => $p->where('selectedPlan', null)->etc());
        $this->assertDatabaseCount('payment_orders', 0);
        $this->assertDatabaseCount('subscriptions', 0);
    }

    public function test_billing_history_and_result_are_scoped_to_the_owner_and_show_stored_status_only(): void
    {
        $this->withoutVite();
        $member = User::factory()->create(['onboarding_step' => 3]);
        $other = User::factory()->create(['onboarding_step' => 3]);
        $owned = $this->order($member);
        $foreign = $this->order($other);
        $this->actingAs($member)->get(route('membership.index', ['view' => 'billing']))
            ->assertOk()->assertInertia(fn (Assert $p) => $p->component('billing/MemberBilling')
                ->has('orders', 1)->where('orders.0.uuid', $owned)->missing('orders.0.gateway_session_id')->etc());
        $this->get(route('membership.index', ['view' => 'checkout-result', 'order' => $owned, 'status' => 'paid']))
            ->assertOk()->assertInertia(fn (Assert $p) => $p->where('order.uuid', $owned)->where('order.status', 'pending')
                ->missing('order.checkout_url_encrypted')->etc());
        foreach ([$foreign, 'missing', (string) Str::uuid()] as $missing) {
            $this->get(route('membership.index', ['view' => 'checkout-result', 'order' => $missing]))
                ->assertOk()->assertInertia(fn (Assert $p) => $p->where('order', null)->etc());
        }
        $this->assertDatabaseCount('payment_orders', 2);
        $this->assertDatabaseCount('subscriptions', 0);
    }

    public function test_guest_cannot_open_billing_views(): void
    {
        foreach (['billing','checkout','checkout-result'] as $view) {
            $this->get(route('membership.index', ['view' => $view]))->assertRedirect(route('login'));
        }
    }

    public function test_guest_and_member_comparison_use_the_published_catalog_without_changing_existing_paths(): void
    {
        $this->withoutVite();
        $this->seed(PlanSeeder::class);
        $this->get(route('pricing'))->assertOk()
            ->assertInertia(fn (Assert $p) => $p->component('public/Pricing')->etc());
        $this->get(route('pricing', ['view' => 'membership']))->assertOk()
            ->assertInertia(fn (Assert $p) => $p->component('billing/GrowthMembership')->where('guest', true)
                ->has('plans', 3)->where('plans.1.code', 'plus')->has('content.learning.rows')->etc());
        $this->get(route('pricing', ['view' => 'checkout', 'plan' => 'plus']))->assertOk()
            ->assertInertia(fn (Assert $p) => $p->component('billing/MemberBilling')->where('guest', true)
                ->where('selectedPlan.code', 'plus')->missing('orders')->missing('order')->etc());
        $this->get(route('pricing', ['view' => 'checkout-result', 'order' => (string) Str::uuid()]))->assertOk()
            ->assertInertia(fn (Assert $p) => $p->component('public/Pricing')->missing('order')->etc());
        $member = User::factory()->create(['onboarding_step' => 3]);
        $this->actingAs($member)->get(route('membership.index'))->assertOk()
            ->assertInertia(fn (Assert $p) => $p->component('billing/GrowthMembership')
                ->where('currentPlanCode', 'free')->has('plans', 3)->etc());
        $this->actingAs($member)->get(route('membership.index', ['view' => 'membership']))->assertOk()
            ->assertInertia(fn (Assert $p) => $p->component('billing/GrowthMembership')
                ->where('currentPlanCode', 'free')->has('plans', 3)->etc());
        $this->get(route('membership.index', ['view' => 'plans']))->assertOk()
            ->assertInertia(fn (Assert $p) => $p->component('billing/Membership')->has('plans', 3)->etc());
        $this->assertDatabaseCount('payment_orders', 0);
        $this->assertDatabaseCount('subscriptions', 0);
    }

    private function order(User $user): string
    {
        $uuid = (string) Str::uuid();
        DB::table('payment_orders')->insert([
            'uuid' => $uuid, 'user_id' => $user->id, 'idempotency_key' => (string) Str::uuid(),
            'product_type' => 'membership', 'product_id' => 1, 'product_snapshot' => '{}',
            'amount_minor' => 39900, 'currency' => 'BDT', 'provider' => 'local-qa',
            'status' => 'pending', 'expires_at' => now()->addMinutes(20),
            'created_at' => now(), 'updated_at' => now(),
        ]);
        return $uuid;
    }
}
