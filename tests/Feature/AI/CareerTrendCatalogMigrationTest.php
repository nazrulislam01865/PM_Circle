<?php

namespace Tests\Feature\AI;

use App\Domain\AI\Services\AiFeatureCatalog;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

final class CareerTrendCatalogMigrationTest extends TestCase
{
    use RefreshDatabase;

    private const CODE = 'trend_draft';

    private function repair(): void
    {
        $migration = require database_path('migrations/2026_12_03_000108_register_career_trend_ai_feature.php');
        $migration->up();
    }

    public function test_fresh_install_registers_staff_feature_and_published_schema(): void
    {
        $feature = DB::table('ai_features')->where('code', self::CODE)->first();
        $this->assertNotNull($feature);
        $this->assertFalse((bool) $feature->enabled);
        $this->assertSame('staff', $feature->min_plan);
        $this->assertSame('gpt-5-nano', $feature->model);
        $this->assertSame(0, (int) $feature->credit_tariff);
        $prompt = DB::table('ai_prompt_versions')->where('feature_code', self::CODE)->where('version', $feature->prompt_version)->first();
        $this->assertNotNull($prompt->published_at);
        $this->assertEquals((new AiFeatureCatalog())->schema(self::CODE, 1), json_decode($prompt->output_schema, true));
    }

    public function test_missing_feature_is_recreated_without_overwriting_an_existing_prompt(): void
    {
        DB::table('ai_features')->where('code', self::CODE)->delete();
        DB::table('ai_prompt_versions')->where('feature_code', self::CODE)->update(['template' => 'Existing approved editorial instructions']);
        $before = DB::table('ai_prompt_versions')->where('feature_code', self::CODE)->get()->all();
        $this->repair();
        $this->repair();
        $this->assertDatabaseHas('ai_features', ['code' => self::CODE, 'enabled' => false]);
        $this->assertEquals($before, DB::table('ai_prompt_versions')->where('feature_code', self::CODE)->get()->all());
        $this->assertSame(1, DB::table('ai_features')->where('code', self::CODE)->count());
    }

    public function test_existing_valid_feature_and_route_are_preserved(): void
    {
        DB::table('ai_features')->where('code', self::CODE)->update(['enabled' => true, 'model' => 'gpt-4.1-mini', 'max_output_tokens' => 1234]);
        DB::table('ai_workspace_feature_routes')->updateOrInsert(['feature_code' => self::CODE], ['strategy' => 'primary_only', 'daily_usd' => 2, 'created_at' => now(), 'updated_at' => now()]);
        $feature = DB::table('ai_features')->where('code', self::CODE)->first();
        $route = DB::table('ai_workspace_feature_routes')->where('feature_code', self::CODE)->first();
        $this->repair();
        $this->assertEquals($feature, DB::table('ai_features')->where('code', self::CODE)->first());
        $this->assertEquals($route, DB::table('ai_workspace_feature_routes')->where('feature_code', self::CODE)->first());
    }

    public function test_unpublished_prompt_is_not_overwritten_and_missing_active_prompt_is_repaired(): void
    {
        DB::table('ai_prompt_versions')->where('feature_code', self::CODE)->update(['published_at' => null]);
        $old = DB::table('ai_prompt_versions')->where('feature_code', self::CODE)->orderBy('version')->get();
        $nextVersion = $old->max('version') + 1;
        DB::table('ai_features')->where('code', self::CODE)->update(['enabled' => true, 'model' => 'gpt-4.1-mini']);
        $this->repair();
        $this->repair();
        $this->assertDatabaseHas('ai_features', ['code' => self::CODE, 'enabled' => true, 'model' => 'gpt-4.1-mini', 'prompt_version' => $nextVersion]);
        $this->assertEquals($old->all(), DB::table('ai_prompt_versions')->whereIn('id', $old->pluck('id'))->orderBy('version')->get()->all());
        $this->assertSame($old->count() + 1, DB::table('ai_prompt_versions')->where('feature_code', self::CODE)->count());
        $this->assertSame(1, DB::table('ai_prompt_versions')->where('feature_code', self::CODE)->whereNotNull('published_at')->count());
    }
}
