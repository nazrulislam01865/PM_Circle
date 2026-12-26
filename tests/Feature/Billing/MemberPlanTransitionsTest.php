<?php

namespace Tests\Feature\Billing;

use App\Domain\Billing\Payments\DTO\VerifiedPayment;
use App\Domain\Billing\Payments\Services\MemberPlanChanges;
use App\Domain\Billing\Queries\CurrentMemberPlan;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Str;
use Tests\Support\FakeMerchantGateway;
use Tests\TestCase;

final class MemberPlanTransitionsTest extends TestCase
{
    use RefreshDatabase;

    private User $member;
    private FakeMerchantGateway $gateway;

    protected function setUp(): void
    {
        parent::setUp();
        $this->travelTo(Carbon::parse('2026-01-31 10:00:00', 'UTC'));
        config(['pmwaypoint.release_stage' => 'commercial', 'payments.enabled' => true,
            'payments.provider' => 'bkash', 'payments.redirect_hosts' => ['merchant-test.example'],
            'pmwaypoint.complimentary_access_suspended' => false]);
        Http::preventStrayRequests();
        $this->app->instance('payments.gateway.bkash', $this->gateway = new FakeMerchantGateway());
        $this->member = User::factory()->create(['onboarding_step' => 3]);
    }

    private function price(string $code, bool $published = true): int
    {
        $id = DB::table('plans')->insertGetId(['code' => $code, 'name' => ucfirst($code), 'active' => true,
            'first_published_at' => $published ? now() : null, 'catalog_revision' => 1,
            'created_at' => now(), 'updated_at' => now()]);
        return DB::table('plan_prices')->insertGetId(['plan_id' => $id, 'months' => 1,
            'currency' => 'BDT', 'amount_minor' => 39000, 'version' => 1, 'active' => true,
            'created_at' => now(), 'updated_at' => now()]);
    }

    private function checkout(int $price, ?string $key = null)
    {
        return $this->actingAs($this->member)->postJson(route('billing.membership.checkout'), [
            'plan_price_id' => $price, 'client_request_key' => $key ?? (string) Str::uuid(),
        ]);
    }

    private function receipt(string $uuid, string $state = 'paid'): void
    {
        $this->gateway->receipt = new VerifiedPayment('bkash', $state.'-'.$uuid, $uuid,
            'transaction-'.$uuid, 39000, 'BDT', $state);
        // Provider notifications are independent of an authenticated browser session.
        $this->app['auth']->forgetGuards();
        $this->postJson('/webhooks/payments/bkash', ['notification' => 'synthetic'])->assertOk();
    }

    private function active(): string
    {
        return app(CurrentMemberPlan::class)->code($this->member);
    }

    private function summary(): array
    {
        return app(MemberPlanChanges::class)->summary($this->member);
    }

    public function test_draft_prices_inactive_plans_and_unconfigured_checkout_never_create_orders(): void
    {
        $draft = $this->price('studio', false);
        $this->checkout($draft)->assertNotFound()->assertJsonPath('code', 'PLAN_PRICE_UNAVAILABLE');
        DB::table('plans')->where('code', 'studio')->update(['first_published_at' => now(), 'active' => false]);
        $this->checkout($draft)->assertNotFound();
        DB::table('plans')->where('code', 'studio')->update(['active' => true]);
        DB::table('plan_prices')->where('id', $draft)->update(['active' => false]);
        $this->checkout($draft)->assertNotFound();
        DB::table('plan_prices')->where('id', $draft)->update(['active' => true]);
        config(['payments.redirect_hosts' => []]);
        $this->assertFalse($this->summary()['checkout_ready']);
        $this->checkout($draft)->assertStatus(503);
        config(['payments.redirect_hosts' => ['merchant-test.example'], 'pmwaypoint.release_stage' => 'free']);
        $this->checkout($draft)->assertStatus(503);
        $this->assertSame(0, $this->gateway->starts);
        $this->assertDatabaseCount('payment_orders', 0);
        $this->assertSame('free', $this->active());
    }

    public function test_grant_only_and_superseded_offers_never_initiate_checkout(): void
    {
        $price = $this->price('studio');
        $old = DB::table('plan_prices')->find($price);
        $grantOnly = DB::table('plan_prices')->insertGetId([
            'plan_id' => $old->plan_id, 'months' => $old->months, 'version' => 2, 'active' => true,
            'amount_minor' => 0, 'currency' => 'BDT', 'created_at' => now(), 'updated_at' => now(),
        ]);
        $this->checkout($price)->assertNotFound()->assertJsonPath('code', 'PLAN_PRICE_UNAVAILABLE');
        $this->checkout($grantOnly)->assertUnprocessable()->assertJsonPath('code', 'PRICE_UNAVAILABLE');
        $this->assertSame(0, $this->gateway->starts);
        $this->assertDatabaseCount('payment_orders', 0);
        $this->assertDatabaseCount('subscriptions', 0);
        $this->assertSame('free', $this->active());
    }

    public function test_pre_release_pending_receipt_keeps_its_original_fulfillment_terms(): void
    {
        $price = $this->price('plus');
        $this->price('pro');
        $uuid = $this->checkout($price)->assertAccepted()->json('order_id');
        // Legacy applications recorded no catalog revision, timing flag, or plan id.
        DB::table('payment_orders')->where('uuid', $uuid)->update(['product_snapshot' => json_encode([
            'plan_code' => 'plus', 'months' => 1, 'price_version' => 1,
        ], JSON_THROW_ON_ERROR)]);
        DB::table('temporary_memberships')->insert(['user_id' => $this->member->id,
            'plan_code' => 'pro', 'months' => 1, 'starts_at' => now()->subDay(), 'ends_at' => now()->addDay(),
            'created_at' => now(), 'updated_at' => now()]);
        $this->receipt($uuid);
        $this->assertDatabaseHas('subscriptions', ['plan_price_id' => $price, 'starts_at' => now()->toDateTimeString()]);
        $this->assertSame('plus', $this->active());
        $this->assertDatabaseHas('temporary_memberships', ['user_id' => $this->member->id, 'plan_code' => 'pro']);
    }

    public function test_settled_plan_change_and_renewal_are_contiguous_no_double_grant_and_free_at_expiry(): void
    {
        $plus = $this->price('plus');
        $studio = $this->price('studio');
        $key = (string) Str::uuid();
        $first = $this->checkout($plus, $key)->assertAccepted()->json('order_id');
        $this->assertSame($first, $this->checkout($plus, $key)->assertAccepted()->json('order_id'));
        $this->assertSame('free', $this->active());
        $this->receipt($first);
        $this->assertSame('plus', $this->active());
        $second = $this->checkout($studio)->assertAccepted()->json('order_id');
        $this->receipt($second);
        $this->receipt($second);
        $third = $this->checkout($studio)->assertAccepted()->json('order_id');
        $this->receipt($third);
        $this->assertSame(3, $this->gateway->starts);
        $this->assertDatabaseCount('subscriptions', 3);
        $terms = DB::table('subscriptions')->orderBy('starts_at')->get();
        $this->assertSame('2026-02-28 10:00:00', $terms[0]->ends_at);
        $this->assertSame($terms[0]->ends_at, $terms[1]->starts_at);
        $this->assertSame($terms[1]->ends_at, $terms[2]->starts_at);
        $this->assertSame($terms[2]->ends_at, $this->summary()['prepaid_through']);
        $this->travelTo(Carbon::parse($terms[1]->starts_at, 'UTC'));
        $this->assertSame('studio', $this->active());
        $this->travelTo(Carbon::parse($terms[2]->ends_at, 'UTC'));
        $this->assertSame('free', $this->active());
        $this->travel(3)->days();
        $this->receipt($this->checkout($studio)->assertAccepted()->json('order_id'));
        $this->assertDatabaseHas('subscriptions', ['starts_at' => now()->toDateTimeString(), 'plan_price_id' => $studio]);
        $this->assertSame('studio', $this->active());
    }

    public function test_member_can_end_own_paid_term_with_confirmation_preserving_prior_and_future_paid_time(): void
    {
        $price = $this->price('studio');
        $this->receipt($this->checkout($price)->assertAccepted()->json('order_id'));
        $first = $this->summary();
        $this->receipt($this->checkout($price)->assertAccepted()->json('order_id'));
        $last = $this->summary();
        $this->assertNotSame($first['cancel_term_id'], $last['cancel_term_id']);
        $route = route('billing.membership.end-at-term');
        $this->actingAs($this->member)->postJson($route, ['term_id' => $last['cancel_term_id']])->assertUnprocessable();
        $this->postJson($route, ['term_id' => $first['cancel_term_id'], 'confirmed' => true])->assertConflict();
        $other = User::factory()->create(['onboarding_step' => 3]);
        $payload = ['term_id' => $last['cancel_term_id'], 'confirmed' => true];
        $this->actingAs($other)->postJson($route, $payload)->assertConflict();
        $this->actingAs($this->member)->postJson($route, $payload)->assertOk()->assertJsonPath('ends_at', $last['prepaid_through']);
        $this->postJson($route, $payload)->assertOk();
        $this->assertTrue($this->summary()['cancel_at_term_end']);
        $this->assertSame(1, DB::table('membership_events')->where('actor_id', $this->member->id)
            ->where('action', 'end_at_term')->count());
        $this->assertDatabaseHas('subscriptions', ['id' => $first['cancel_term_id'], 'status' => 'active']);
        $this->assertSame('studio', $this->active());
        $this->travelTo(Carbon::parse($last['prepaid_through'], 'UTC'));
        $this->assertSame('free', $this->active());
        $this->assertDatabaseCount('payment_orders', 2);
    }

    public function test_existing_comp_grant_preserved_and_retirement_does_not_void_a_verified_receipt(): void
    {
        $price = $this->price('studio');
        $this->price('pro');
        DB::table('temporary_memberships')->insert(['user_id' => $this->member->id, 'plan_code' => 'pro', 'months' => 1,
            'starts_at' => now()->subDay(), 'ends_at' => now()->addDay(), 'created_at' => now(), 'updated_at' => now()]);
        $this->assertSame('pro', $this->active());
        $uuid = $this->checkout($price)->assertAccepted()->json('order_id');
        DB::table('plans')->where('code','studio')->update(['active' => false]);
        DB::table('plan_prices')->where('id',$price)->update(['active' => false]);
        config(['payments.enabled' => false]);
        $this->receipt($uuid);
        $this->assertDatabaseHas('subscriptions', ['plan_price_id' => $price,
            'starts_at' => '2026-02-01 10:00:00', 'ends_at' => '2026-03-01 10:00:00']);
        $this->assertSame('pro', $this->active());
        $this->travel(1)->days();
        $this->assertSame('studio', $this->active());
        $this->assertDatabaseHas('temporary_memberships', ['user_id' => $this->member->id, 'plan_code' => 'pro']);
    }

    public function test_reversal_of_future_term_preserves_dates_and_does_not_revoke_active_term(): void
    {
        $price = $this->price('studio');
        $this->receipt($this->checkout($price)->assertAccepted()->json('order_id'));
        $renewal = $this->checkout($price)->assertAccepted()->json('order_id');
        $this->receipt($renewal);
        $tail = $this->summary();
        $this->receipt($renewal, 'refunded');
        $this->assertDatabaseHas('subscriptions', ['id' => $tail['cancel_term_id'], 'ends_at' => $tail['prepaid_through'],
            'starts_at' => '2026-02-28 10:00:00', 'status' => 'revoked']);
        $this->assertSame('studio', $this->active());
        $this->travelTo(Carbon::parse('2026-02-28 10:00:00', 'UTC'));
        $this->assertSame('free', $this->active());
        $this->assertDatabaseHas('payment_orders', ['uuid' => $renewal, 'status' => 'refunded']);
    }
}
