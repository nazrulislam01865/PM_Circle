<?php

namespace Tests\Feature\AI;

use App\Domain\AI\Services\AiDirectUsage;
use App\Domain\AI\Support\AiFailure;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

final class AiWorkspaceCompletionTest extends TestCase
{
    use RefreshDatabase;

    private const PRICE = ['input' => 1, 'cached' => 1, 'output' => 1];
    private const KEY = ['ref' => 'credential:env:resume_extract_api_key', 'limit' => null];

    public function test_monthly_limit_reserves_and_settles_across_days(): void
    {
        config()->set('pm-ai.global_daily_budget_usd', 10);
        config()->set('pm-ai.global_monthly_budget_usd', .15);
        $this->travelTo(now('UTC')->startOfMonth()->addDays(2));
        $usage = app(AiDirectUsage::class);
        $id = $usage->begin('resume_extract', 'gpt-4o-mini', self::PRICE, .10, self::KEY);
        $usage->settle($id, 50000, 50000);
        $this->travel(1)->days();
        try {
            $usage->begin('resume_extract', 'gpt-4o-mini', self::PRICE, .10, self::KEY);
            $this->fail('Monthly cap must reject the second reservation.');
        } catch (AiFailure $failure) {
            $this->assertSame('MONTHLY_AI_BUDGET_REACHED', $failure->safeCode);
        }
        $this->assertDatabaseCount('ai_requests', 1);
        $this->assertEqualsWithDelta(.10, (float) DB::table('ai_budget_usage')->where('scope', 'global-month')->value('spent_usd'), .000000001);
        $this->assertEqualsWithDelta(0, (float) DB::table('ai_budget_usage')->where('scope', 'global-month')->value('reserved_usd'), .000000001);
    }

    public function test_feature_cap_and_unknown_outcome_keep_reservations(): void
    {
        config()->set('pm-ai.global_daily_budget_usd', 10);
        config()->set('pm-ai.global_monthly_budget_usd', 10);
        DB::table('ai_workspace_feature_routes')->insert(['feature_code' => 'resume_extract', 'daily_usd' => .10, 'strategy' => 'primary_only', 'created_at' => now(), 'updated_at' => now()]);
        $usage = app(AiDirectUsage::class);
        $id = $usage->begin('resume_extract', 'gpt-4o-mini', self::PRICE, .08, self::KEY);
        $usage->unknown($id);
        try {
            $usage->begin('resume_extract', 'gpt-4o-mini', self::PRICE, .04, self::KEY);
            $this->fail('Unknown provider outcome must retain its feature reservation.');
        } catch (AiFailure $failure) {
            $this->assertSame('FEATURE_AI_BUDGET_REACHED', $failure->safeCode);
        }
        $this->assertDatabaseCount('ai_requests', 1);
        $this->assertDatabaseHas('ai_requests', ['id' => $id, 'status' => 'provider_status_unknown']);
        $this->assertEqualsWithDelta(.08, (float) DB::table('ai_budget_usage')->where('scope', 'feature:resume_extract')->value('reserved_usd'), .000000001);
        $this->assertEqualsWithDelta(.08, (float) DB::table('ai_budget_usage')->where('scope', self::KEY['ref'])->value('reserved_usd'), .000000001);
    }
    public function test_member_extraction_uses_wallet_and_releases_unsuccessful_holds(): void
    {
        config()->set('pm-ai.global_daily_budget_usd', 10);
        config()->set('pm-ai.global_monthly_budget_usd', 10);
        $member = \App\Models\User::factory()->create();
        $credits = app(\App\Domain\AI\Services\AiCreditService::class);
        $credits->grant($member->id, 'test', 'extraction-credit-test', 100);
        // The shared wallet alone does not entitle Free members to private AI extraction.
        $usage = app(AiDirectUsage::class);
        try {
            $usage->begin('resume_extract', 'gpt-4o-mini', self::PRICE, .10, self::KEY, memberId: $member->id, hold: 30, creditRate: 2);
            $this->fail('Free member must not gain extraction access from credits alone.');
        } catch (AiFailure $failure) {
            $this->assertSame('NOT_ENTITLED', $failure->safeCode);
        }
        $this->assertDatabaseCount('ai_requests', 0);
        $this->assertSame(100, $credits->balance($member->id)['available']);
        $this->seed(\Database\Seeders\PlanSeeder::class);
        $price = \App\Models\Plan::where('code', 'plus')->firstOrFail()->prices()->where('months', 1)->firstOrFail();
        DB::table('subscriptions')->insert([
            'user_id' => $member->id, 'plan_price_id' => $price->id, 'status' => 'active',
            'starts_at' => now()->subDay(), 'ends_at' => now()->addDays(29), 'created_at' => now(), 'updated_at' => now(),
        ]);
        $id = $usage->begin('resume_extract', 'gpt-4o-mini', self::PRICE, .10, self::KEY, memberId: $member->id, hold: 30, creditRate: 2);
        $this->assertSame(70, $credits->balance($member->id)['available']);
        $usage->settle($id, 2500, 1500);
        $usage->settle($id, 2500, 1500); // duplicate settlement cannot charge again
        $this->assertSame(92, $credits->balance($member->id)['available']);
        $this->assertDatabaseHas('ai_requests', ['id' => $id, 'user_id' => $member->id, 'status' => 'completed', 'final_charge' => 8]);
        $failed = $usage->begin('resume_extract', 'gpt-4o-mini', self::PRICE, .10, self::KEY, memberId: $member->id, hold: 30, creditRate: 2);
        $usage->settle($failed, 2500, 10000, 0, 'EXTRACTION_OUTPUT_LIMIT');
        $this->assertSame(92, $credits->balance($member->id)['available']);
        $this->assertSame(0, $credits->balance($member->id)['reserved']);
        $this->assertDatabaseHas('ai_requests', ['id' => $failed, 'status' => 'failed', 'error_code' => 'EXTRACTION_OUTPUT_LIMIT', 'final_charge' => 0, 'output_tokens' => 10000]);
        try {
            $usage->begin('resume_extract', 'gpt-4o-mini', self::PRICE, .10, self::KEY, memberId: $member->id, hold: 100, creditRate: 2);
            $this->fail('Insufficient credits must reject admission.');
        } catch (AiFailure $failure) {
            $this->assertSame('INSUFFICIENT_CREDITS', $failure->safeCode);
        }
        $this->assertDatabaseCount('ai_requests', 2);
    }
}
