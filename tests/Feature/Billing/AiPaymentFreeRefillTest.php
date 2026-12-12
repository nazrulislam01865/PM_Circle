<?php

namespace Tests\Feature\Billing;

use App\Domain\AI\Services\AiCreditService;
use App\Domain\AI\Services\AiSubscriptionGrantService;
use App\Domain\Billing\Queries\ModuleAccess;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Tests\TestCase;

final class AiPaymentFreeRefillTest extends TestCase
{
    use RefreshDatabase;

    private User $member;
    private int $pack;

    protected function setUp(): void
    {
        parent::setUp();
        $this->travelTo(Carbon::parse('2026-12-12 10:00:00', 'UTC'));
        config()->set(['pm-ai.enabled' => true, 'pm-ai.payment_free_refills' => true,
            'pm-ai.payment_free_refills_daily_limit' => 1, 'payments.enabled' => false,
            'pm-ai.purchases_enabled' => false]);
        $this->member = User::factory()->create(['is_admin' => false, 'status' => 'active',
            'email_verified_at' => now(), 'onboarding_step' => 3]);
        $this->pack = DB::table('ai_credit_packages')->insertGetId(['code' => 'refill-test',
            'title' => 'Refill test', 'credits' => 50000, 'price_minor' => 30000, 'currency' => 'BDT',
            'expires_after_days' => 10, 'version' => 1, 'active' => true,
            'created_at' => now(), 'updated_at' => now()]);
    }

    private function payload(?string $key = null, string $provider = 'bkash'): array
    {
        return ['package_id' => $this->pack, 'client_request_key' => $key ?? (string) Str::uuid(), 'provider' => $provider];
    }

    public function test_refill_is_additive_idempotent_and_never_creates_a_payment(): void
    {
        $credits = app(AiCreditService::class);
        $credits->grant($this->member->id, 'admin_adjustment', 'existing', 1000, now()->addMonth());
        $this->actingAs($this->member)->getJson(route('billing.ai.packages'))->assertOk()
            ->assertJsonPath('payment_free', true)->assertJsonPath('enabled', true)
            ->assertJsonPath('providers', ['bkash', 'sslcommerz'])->assertJsonPath('remaining_refills', 1);
        $payload = $this->payload();
        $this->postJson(route('billing.ai.refill'), $payload + ['credits' => 999999, 'status' => 'paid', 'amount_minor' => 1])
            ->assertOk()->assertJsonPath('credits', 50000)->assertJsonPath('created', true)
            ->assertJsonPath('payment_status', 'simulated_paid')->assertJsonPath('provider', 'bkash')
            ->assertJsonPath('amount_minor', 30000)->assertJsonMissingPath('checkout_url');
        $this->postJson(route('billing.ai.refill'), $payload)->assertOk()->assertJsonPath('created', false);
        $this->postJson(route('billing.ai.refill'), array_replace($payload, ['provider' => 'sslcommerz']))
            ->assertStatus(409)->assertJsonPath('code', 'IDEMPOTENCY_KEY_REUSED');
        $this->assertSame(51000, $credits->balance($this->member->id)['available']);
        $this->postJson(route('billing.ai.refill'), $this->payload())->assertStatus(429)
            ->assertJsonPath('code', 'REFILL_DAILY_LIMIT');
        $this->assertDatabaseHas('ai_credit_grants', ['user_id' => $this->member->id,
            'source' => 'payment_free_refill', 'source_ref' => 'package:'.$this->pack.':provider:bkash:price:30000:request:'.$payload['client_request_key'],
            'total' => 50000, 'expires_at' => '2026-12-22 10:00:00']);
        $this->assertDatabaseCount('payment_orders', 0);
        $this->assertDatabaseCount('payment_events', 0);
        $this->travel(11)->days();
        $this->assertSame(1000, $credits->balance($this->member->id)['available']);
    }

    public function test_sslcommerz_simulation_and_method_validation(): void
    {
        $this->actingAs($this->member);
        $payload = $this->payload(provider: 'sslcommerz');
        $this->postJson(route('billing.ai.refill'), array_replace($payload, ['provider' => 'nagad']))
            ->assertUnprocessable()->assertJsonValidationErrors('provider');
        $this->postJson(route('billing.ai.refill'), array_diff_key($payload, ['provider' => true]))
            ->assertUnprocessable()->assertJsonValidationErrors('provider');
        $this->assertDatabaseCount('ai_credit_grants', 0);
        $this->postJson(route('billing.ai.refill'), $payload)->assertOk()
            ->assertJsonPath('provider', 'sslcommerz')->assertJsonPath('payment_status', 'simulated_paid')
            ->assertJsonPath('amount_minor', 30000)->assertJsonMissingPath('checkout_url');
        $this->assertSame(50000, app(AiCreditService::class)->balance($this->member->id)['available']);
        $this->assertDatabaseCount('payment_orders', 0);
        $this->assertDatabaseCount('payment_events', 0);
    }

    public function test_disabled_mode_and_published_membership_restriction_are_enforced(): void
    {
        $this->actingAs($this->member);
        config()->set('pm-ai.payment_free_refills', false);
        $this->postJson(route('billing.ai.refill'), $this->payload())->assertStatus(503);
        config()->set('pm-ai.payment_free_refills', true);
        $matrix = ModuleAccess::baseline();
        $matrix['refill'][0] = false;
        DB::table('membership_module_access')->where('id', 1)->update(['published' => json_encode($matrix)]);
        $this->app->forgetScopedInstances();
        $this->getJson(route('billing.ai.packages'))->assertOk()->assertJsonPath('eligible', false);
        $this->postJson(route('billing.ai.refill'), $this->payload())->assertForbidden();
        $this->assertDatabaseCount('ai_credit_grants', 0);
    }

    public function test_paid_monthly_credits_renew_for_both_plans_and_keep_valid_refills(): void
    {
        $other = User::factory()->create(['is_admin' => false, 'status' => 'active', 'email_verified_at' => now(), 'onboarding_step' => 3]);
        $admin = User::factory()->create(['is_admin' => true]);
        $start = now()->copy();
        foreach ([['plus', $this->member, 10000], ['pro', $other, 20000]] as [$plan, $member, $amount]) {
            $planId = DB::table('plans')->insertGetId(['code' => $plan, 'name' => ucfirst($plan), 'active' => true,
                'created_at' => now(), 'updated_at' => now()]);
            $price = DB::table('plan_prices')->insertGetId(['plan_id' => $planId, 'months' => 3,
                'amount_minor' => 100000, 'currency' => 'BDT', 'version' => 1, 'active' => true,
                'created_at' => now(), 'updated_at' => now()]);
            DB::table('subscriptions')->insert(['user_id' => $member->id, 'plan_price_id' => $price,
                'status' => 'active', 'starts_at' => $start, 'ends_at' => $start->copy()->addMonthsNoOverflow(3),
                'created_at' => now(), 'updated_at' => now()]);
            DB::table('ai_plan_allowances')->insert(['plan_code' => $plan, 'version' => 1,
                'monthly_credits' => $amount, 'auto_issue' => true, 'active_from_utc' => now(),
                'approved_by' => $admin->id, 'created_at' => now(), 'updated_at' => now()]);
        }
        $service = app(AiSubscriptionGrantService::class);
        $credits = app(AiCreditService::class);
        $this->assertSame(2, $service->grantDueCycles());
        $this->assertSame(0, $service->grantDueCycles());
        $this->travelTo($start->copy()->addDays(28));
        $this->actingAs($this->member)->postJson(route('billing.ai.refill'), $this->payload())->assertOk();
        $this->travelTo($start->copy()->addMonthNoOverflow());
        $this->assertSame(2, $service->grantDueCycles());
        $this->assertSame(0, $service->grantDueCycles());
        $this->assertSame(60000, $credits->balance($this->member->id)['available']);
        $this->assertSame(20000, $credits->balance($other->id)['available']);
        $this->travelTo($start->copy()->addMonthsNoOverflow(3));
        $this->assertSame(0, $service->grantDueCycles());
        $this->assertSame(0, $credits->balance($this->member->id)['available']);
        $this->assertSame(0, $credits->balance($other->id)['available']);
    }
}
