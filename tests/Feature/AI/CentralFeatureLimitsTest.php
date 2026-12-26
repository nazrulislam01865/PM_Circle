<?php

namespace Tests\Feature\AI;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Http;
use Tests\TestCase;

final class CentralFeatureLimitsTest extends TestCase
{
    use RefreshDatabase;

    private const URL = '/pmwayadmin/ai/usage-management/feature-limits/';

    public function test_central_policy_changes_preserve_other_routes_wallets_and_tariff_history(): void
    {
        Http::preventStrayRequests();
        $admin = User::factory()->create(['is_admin' => true, 'status' => 'active', 'email_verified_at' => now()]);
        DB::table('ai_features')->where('code', 'resume_rewrite')->update(['credit_tariff' => 1, 'daily_limit' => 3, 'tariff_version' => 7]);
        DB::table('ai_workspace_feature_routes')->updateOrInsert(['feature_code' => 'resume_rewrite'], ['daily_usd' => 2, 'strategy' => 'primary_only', 'created_at' => now(), 'updated_at' => now()]);
        $before = DB::table('ai_features')->where('code', 'resume_rewrite')->first();
        $other = DB::table('ai_features')->where('code', '!=', 'resume_rewrite')->orderBy('code')->get();
        $wallets = DB::table('ai_credit_wallets')->orderBy('user_id')->get();
        $grants = DB::table('ai_credit_grants')->orderBy('id')->get();
        $this->actingAs($admin)->putJson(self::URL.'resume_rewrite', ['credit_tariff' => 2, 'request_daily_limit' => null, 'daily_usd' => null])->assertOk();
        $this->assertDatabaseHas('ai_features', ['code' => 'resume_rewrite', 'credit_tariff' => 2, 'tariff_version' => 8, 'daily_limit' => null, 'model' => $before->model, 'enabled' => $before->enabled]);
        $this->assertDatabaseHas('ai_workspace_feature_routes', ['feature_code' => 'resume_rewrite', 'daily_usd' => null, 'strategy' => 'primary_only']);
        $this->assertEquals($other, DB::table('ai_features')->where('code', '!=', 'resume_rewrite')->orderBy('code')->get());
        $this->assertEquals($wallets, DB::table('ai_credit_wallets')->orderBy('user_id')->get());
        $this->assertEquals($grants, DB::table('ai_credit_grants')->orderBy('id')->get());
        $this->assertDatabaseHas('ai_audit_events', ['action' => 'feature.usage.update', 'actor_id' => $admin->id]);
        $this->putJson(self::URL.'resume_rewrite', ['credit_tariff' => 2])->assertOk();
        $this->assertDatabaseHas('ai_features', ['code' => 'resume_rewrite', 'tariff_version' => 8]);
        Http::assertNothingSent();
    }

    public function test_paid_caps_cannot_be_reintroduced_and_migration_preserves_other_policies(): void
    {
        $admin = User::factory()->create(['is_admin' => true, 'status' => 'active', 'email_verified_at' => now()]);
        $this->actingAs($admin)->putJson(self::URL.'resume_rewrite', ['request_daily_limit' => 3])->assertUnprocessable();
        $this->putJson(self::URL.'resume_rewrite', ['daily_usd' => 1])->assertUnprocessable();
        $this->putJson('/pmwayadmin/ai/workspace/features/lesson_ai_assistant', ['primary_model' => 'gpt-5-nano', 'strategy' => 'primary_only', 'daily_usd' => 1])->assertUnprocessable();
        DB::table('ai_features')->where('code', 'resume_rewrite')->update(['daily_limit' => 3, 'credit_tariff' => 2]);
        // daily_challenge_review is registered by the seeder, not by migrations.
        $this->seed(\Database\Seeders\DailyChallengeAiSeeder::class);
        DB::table('ai_features')->where('code', 'daily_challenge_review')->update(['daily_limit' => 4]);
        foreach (['resume_rewrite', 'resume_extract', 'scenario_generate'] as $code) {
            DB::table('ai_workspace_feature_routes')->updateOrInsert(['feature_code' => $code], ['daily_usd' => 2, 'strategy' => 'primary_only', 'created_at' => now(), 'updated_at' => now()]);
        }
        $wallets = DB::table('ai_credit_wallets')->orderBy('user_id')->get();
        $grants = DB::table('ai_credit_grants')->orderBy('id')->get();
        $migration = require database_path('migrations/2026_12_02_000102_clear_paid_ai_feature_caps.php');
        $migration->up();
        $migration->up(); // Re-running must be harmless.
        $this->assertDatabaseHas('ai_features', ['code' => 'resume_rewrite', 'daily_limit' => null, 'credit_tariff' => 2]);
        $this->assertDatabaseHas('ai_features', ['code' => 'daily_challenge_review', 'daily_limit' => 4]);
        $this->assertDatabaseHas('ai_workspace_feature_routes', ['feature_code' => 'resume_rewrite', 'daily_usd' => null]);
        $this->assertDatabaseHas('ai_workspace_feature_routes', ['feature_code' => 'resume_extract', 'daily_usd' => 2]);
        $this->assertDatabaseHas('ai_workspace_feature_routes', ['feature_code' => 'scenario_generate', 'daily_usd' => 2]);
        $this->assertEquals($wallets, DB::table('ai_credit_wallets')->orderBy('user_id')->get());
        $this->assertEquals($grants, DB::table('ai_credit_grants')->orderBy('id')->get());
    }

    public function test_extraction_safety_and_free_editorial_policies_remain_enforced(): void
    {
        $admin = User::factory()->create(['is_admin' => true, 'status' => 'active', 'email_verified_at' => now()]);
        $this->actingAs($admin)->putJson(self::URL.'resume_extract', ['request_daily_limit' => null])->assertUnprocessable();
        $this->putJson(self::URL.'resume_extract', ['credit_tariff' => 1])->assertUnprocessable();
        $this->putJson(self::URL.'daily_challenge_review', ['credit_tariff' => 1])->assertUnprocessable();
        $this->putJson(self::URL.'resume_extract', ['request_daily_limit' => 7, 'daily_usd' => 2])->assertOk();
        $this->assertDatabaseHas('ai_workspace_feature_routes', ['feature_code' => 'resume_extract', 'request_daily_limit' => 7, 'daily_usd' => 2]);
        $this->putJson(self::URL.'unknown', ['daily_usd' => 2])->assertNotFound();
        $this->actingAs(User::factory()->create(['is_admin' => false]))->putJson(self::URL.'resume_rewrite', ['credit_tariff' => 5])->assertForbidden();
    }
}
