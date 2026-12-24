<?php

namespace Tests\Feature\AI;

use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

final class PmpLocalTestBootstrapTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        config()->set('pm-ai.shared_assistant_allowance', false);
        config()->set('pm-ai.allowed_models', ['gpt-5-nano']);
        // Migrations register other AI features; assert changes relative to this baseline.
        $this->baselineFeatures = DB::table('ai_features')->count();
        $this->baselinePrompts = DB::table('ai_prompt_versions')->count();
    }

    private int $baselineFeatures;

    private int $baselinePrompts;

    private function assertNoPmpFeaturesCreated(): void
    {
        $this->assertSame(0, DB::table('ai_features')->whereIn('code', ['pmp_explain', 'pmp_followup'])->count());
        $this->assertDatabaseCount('ai_features', $this->baselineFeatures);
    }

    private const OPTIONS = ['--input-rate' => '0.40', '--cached-rate' => '0.10', '--output-rate' => '1.60', '--explain-credits' => '2', '--followup-credits' => '1'];

    public function test_local_bootstrap_configures_positive_charges_and_is_repeatable(): void
    {
        $this->artisan('pm-ai:setup-pmp-chat', self::OPTIONS)->assertExitCode(0);

        foreach (['pmp_explain', 'pmp_followup'] as $code) {
            $this->assertDatabaseHas('ai_features', [
                'code' => $code,
                'enabled' => true,
                'model' => 'gpt-5-nano',
                'credit_tariff' => $code === 'pmp_explain' ? 2 : 1,
            ]);
            $this->assertSame(1, DB::table('ai_prompt_versions')
                ->where('feature_code', $code)->whereNotNull('published_at')->count());
        }
        $this->assertSame($this->baselineFeatures + 2, DB::table('ai_features')->count());
        $this->assertDatabaseHas('ai_chat_limit_policies', [
            'plan_code' => 'plus', 'feature_scope' => 'all-member-ai',
            'max_daily' => 0, 'max_cycle' => 0,
            'max_per_conversation' => 0, 'max_concurrent' => 1, 'max_cycle_tokens' => null,
        ]);
        $this->assertDatabaseHas('ai_chat_limit_policies', [
            'plan_code' => 'pro', 'feature_scope' => 'all-member-ai',
            'max_daily' => 0, 'max_cycle' => 0,
            'max_per_conversation' => 0, 'max_concurrent' => 1, 'max_cycle_tokens' => null,
        ]);
        $this->assertSame(1, DB::table('ai_model_prices')->where('model', 'gpt-5-nano')->count());
        $this->assertSame(1200, (int) DB::table('ai_features')->where('code', 'pmp_explain')
            ->value('max_output_tokens'));
        $this->assertSame(1000, (int) DB::table('ai_features')->where('code', 'pmp_followup')
            ->value('max_output_tokens'));

        $this->artisan('pm-ai:setup-pmp-chat', self::OPTIONS)->assertExitCode(0);
        $this->assertSame($this->baselineFeatures + 2, DB::table('ai_features')->count());
        $this->assertSame($this->baselinePrompts + 2, DB::table('ai_prompt_versions')->count());
        $this->assertSame(2, DB::table('ai_chat_limit_policies')->count());
        $this->assertSame(1, DB::table('ai_model_prices')->count());
    }

    public function test_zero_charge_setup_is_rejected_even_in_legacy_mode(): void
    {
        $this->artisan('pm-ai:setup-pmp-chat', ['--local-test' => true])->assertExitCode(1);
        $this->artisan('pm-ai:setup-pmp-chat', [...self::OPTIONS, '--explain-credits' => '0'])->assertExitCode(1);
        $this->assertNoPmpFeaturesCreated();
        $this->assertDatabaseCount('ai_model_prices', 0);
    }

    public function test_local_bootstrap_never_overrides_the_model_allowlist(): void
    {
        config()->set('pm-ai.allowed_models', ['gpt-4.1-mini']);

        $this->artisan('pm-ai:setup-pmp-chat', self::OPTIONS)->assertExitCode(1);
        $this->assertNoPmpFeaturesCreated();
        $this->assertDatabaseCount('ai_model_prices', 0);
    }

    public function test_production_environment_refuses_local_test_bootstrap(): void
    {
        $this->app->instance('env', 'production');

        $this->artisan('pm-ai:setup-pmp-chat', self::OPTIONS)->assertExitCode(1);
        $this->assertNoPmpFeaturesCreated();
    }
}
