<?php

namespace Tests\Feature\AI;

use App\Domain\AI\Services\AiFeatureCatalog;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Crypt;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Http;
use Tests\TestCase;

final class CourseAuthoringPrimaryConnectionTest extends TestCase
{
    use RefreshDatabase;

    private const URL = '/pmwayadmin/ai/workspace/connection/course_outline';
    private const MODEL = 'gpt-5-nano';

    private function setupCourse(): int
    {
        config()->set(['pm-ai.enabled' => true, 'pm-ai.allowed_models' => [self::MODEL, 'gpt-4.1-mini'],
            'pm-ai.global_daily_budget_usd' => 10, 'pm-ai.global_monthly_budget_usd' => 100, 'pm-ai.editorial_budget_usd' => 5]);
        Http::preventStrayRequests();
        foreach ([self::MODEL, 'gpt-4.1-mini'] as $model) {
            DB::table('ai_model_prices')->insert(['model' => $model, 'effective_from' => now()->subDay(), 'input_usd_per_m' => 1,
                'cached_input_usd_per_m' => 0.1, 'output_usd_per_m' => 2, 'created_at' => now(), 'updated_at' => now()]);
        }
        $provider = DB::table('ai_workspace_providers')->where('adapter', 'openai')->where('is_default', true)->value('id');
        $id = DB::table('ai_workspace_credentials')->insertGetId(['slot' => 'api_key', 'name' => 'Course primary test',
            'secret_encrypted' => Crypt::encryptString('synthetic-course-primary'), 'suffix' => 'mary', 'enabled' => true, 'provider_id' => $provider,
            'health_code' => 'OPERATION_VERIFIED', 'checked_at' => now(), 'created_at' => now(), 'updated_at' => now()]);
        foreach (AiFeatureCatalog::COURSE_AUTHORING as $stage) {
            DB::table('ai_features')->where('code', $stage)->update(['model' => '', 'enabled' => false]);
            DB::table('ai_workspace_feature_routes')->updateOrInsert(['feature_code' => $stage], ['strategy' => 'primary_only', 'daily_usd' => $stage === AiFeatureCatalog::COURSE_OUTLINE ? 1.25 : 2.75, 'created_at' => now(), 'updated_at' => now()]);
        }
        $this->actingAs(User::factory()->create(['is_admin' => true, 'status' => 'active', 'email_verified_at' => now()]));
        return $id;
    }

    public function test_verification_and_atomic_assignment_use_exact_generation_key_and_model_and_leave_tutor_alone(): void
    {
        $id = $this->setupCourse();
        $backup = DB::table('ai_workspace_credentials')->insertGetId([
            'slot' => 'api_key', 'name' => 'Dedicated lesson backup', 'secret_encrypted' => Crypt::encryptString('synthetic-lesson-backup'),
            'suffix' => 'ckup', 'enabled' => true, 'provider_id' => DB::table('ai_workspace_credentials')->where('id', $id)->value('provider_id'),
            'health_code' => 'OPERATION_VERIFIED', 'checked_at' => now(), 'created_at' => now(), 'updated_at' => now(),
        ]);
        DB::table('ai_workspace_feature_routes')->where('feature_code', AiFeatureCatalog::COURSE_LESSON)->update(['strategy' => 'priority_failover', 'backup_credential_id' => $backup, 'backup_model' => 'gpt-4.1-mini']);
        $tutor = DB::table('ai_features')->where('code', AiFeatureCatalog::LESSON_ASSISTANT)->value('model');
        $data = ['credential_id' => $id, 'expected' => 'default', 'primary_model' => self::MODEL, 'expected_model' => null,
            'expected_pair' => ['selected' => 'default', 'model' => null]];
        $this->getJson(self::URL)->assertOk()->assertJsonPath('paired.divergent', false)->assertJsonPath('model', null)->assertDontSee('synthetic-course-primary');
        $this->putJson(self::URL, $data)->assertUnprocessable(); // Generic green key health is not a model receipt.
        Http::fake(['https://api.openai.com/v1/responses' => Http::response(['status' => 'completed', 'output' => [['content' => [['type' => 'output_text', 'text' => 'OK']]]], 'usage' => ['input_tokens' => 10, 'output_tokens' => 5]])]);
        $this->postJson('/pmwayadmin/ai/workspace/credentials/'.$id.'/test', ['feature' => AiFeatureCatalog::COURSE_OUTLINE, 'model' => self::MODEL])
            ->assertOk()->assertJsonPath('code', 'OPERATION_VERIFIED');
        Http::assertSent(fn ($r) => $r['model'] === self::MODEL && $r->hasHeader('Authorization', 'Bearer synthetic-course-primary'));
        $this->getJson(self::URL)->assertOk()->assertJsonFragment(['verified_models' => [self::MODEL]]);
        $this->putJson(self::URL, [...$data, 'primary_model' => 'gpt-4.1-mini'])->assertUnprocessable();
        $this->putJson(self::URL, $data)->assertOk();
        foreach (AiFeatureCatalog::COURSE_AUTHORING as $stage) {
            $this->assertDatabaseHas('ai_features', ['code' => $stage, 'enabled' => false, 'model' => self::MODEL]);
            $this->assertDatabaseHas('ai_workspace_feature_routes', ['feature_code' => $stage, 'primary_credential_id' => $id, 'daily_usd' => $stage === AiFeatureCatalog::COURSE_OUTLINE ? 1.25 : 2.75]);
        }
        $this->assertSame($tutor, DB::table('ai_features')->where('code', AiFeatureCatalog::LESSON_ASSISTANT)->value('model'));
        $this->assertDatabaseHas('ai_workspace_feature_routes', ['feature_code' => AiFeatureCatalog::COURSE_LESSON, 'strategy' => 'priority_failover', 'backup_credential_id' => $backup, 'backup_model' => 'gpt-4.1-mini']);
        $this->assertDatabaseHas('ai_workspace_feature_routes', ['feature_code' => AiFeatureCatalog::COURSE_OUTLINE, 'strategy' => 'primary_only', 'backup_credential_id' => null]);
        // A rotated secret may retain the same key ID and green health but not its model receipt.
        DB::table('ai_workspace_credentials')->where('id', $id)->increment('revision');
        $current = $this->getJson(self::URL)->assertOk()->json();
        $credential = collect($current['credentials'])->firstWhere('id', (string) $id);
        $this->assertSame([], $credential['verified_models']);
        $this->putJson(self::URL, [...$data, 'expected' => (string) $id, 'expected_model' => self::MODEL,
            'expected_pair' => ['selected' => (string) $id, 'model' => self::MODEL]])->assertUnprocessable();
        Http::assertSentCount(1);
    }

    public function test_second_stage_conflict_is_visible_and_rolls_back_and_member_cannot_change_routes(): void
    {
        $id = $this->setupCourse();
        DB::table('ai_features')->where('code', AiFeatureCatalog::COURSE_LESSON)->update(['model' => 'gpt-4.1-mini']);
        $this->getJson(self::URL)->assertOk()->assertJsonPath('paired.divergent', true)->assertJsonPath('connection.code', 'COURSE_ROUTES_DIFFER');
        $data = ['credential_id' => $id, 'expected' => 'default', 'primary_model' => self::MODEL, 'expected_model' => null,
            'expected_pair' => ['selected' => 'default', 'model' => null]];
        $this->putJson(self::URL, $data)->assertConflict();
        $this->assertDatabaseHas('ai_workspace_feature_routes', ['feature_code' => AiFeatureCatalog::COURSE_OUTLINE, 'primary_credential_id' => null]);
        $this->actingAs(User::factory()->create(['is_admin' => false]));
        $this->getJson(self::URL)->assertForbidden();
        $this->putJson(self::URL, $data)->assertForbidden();
        Http::assertNothingSent();
    }
}
