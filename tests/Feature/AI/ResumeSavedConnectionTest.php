<?php

namespace Tests\Feature\AI;

use App\Domain\AI\Services\CvExtractionService;
use App\Domain\Identity\Services\ResumeDocument;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Http;
use Tests\TestCase;

final class ResumeSavedConnectionTest extends TestCase
{
    use RefreshDatabase;

    public function test_saved_extraction_connection_uses_private_key_and_schema_without_member_credits(): void
    {
        config()->set(['pm-ai.enabled' => true, 'pm-ai.allowed_models' => ['gpt-4.1-mini'], 'pm-ai.api_key' => 'unrelated-key', 'pm-ai.resume_extract_api_key' => 'synthetic-extraction-key', 'pm-ai.global_daily_budget_usd' => 10]);
        DB::table('ai_model_prices')->insert(['model' => 'gpt-4.1-mini', 'effective_from' => now()->subDay(), 'input_usd_per_m' => 1, 'cached_input_usd_per_m' => 1, 'output_usd_per_m' => 1, 'created_at' => now(), 'updated_at' => now()]);
        DB::table('ai_workspace_feature_routes')->insert(['feature_code' => 'resume_extract', 'primary_model' => 'gpt-4.1-mini', 'enabled_override' => true, 'output_token_limit' => 3000, 'strategy' => 'primary_only', 'created_at' => now(), 'updated_at' => now()]);
        $admin = User::factory()->create(['is_admin' => true, 'status' => 'active', 'email_verified_at' => now()]);
        Http::preventStrayRequests();
        Http::fake(['https://api.openai.com/v1/responses' => Http::sequence()->push(['error' => ['code' => 'invalid_api_key', 'message' => 'private upstream detail']], 401)->push(['status' => 'completed', 'usage' => ['input_tokens' => 100, 'output_tokens' => 80], 'output' => [['content' => [['type' => 'output_text', 'text' => json_encode(['fields' => ['name' => 'Example Candidate', 'role' => '', 'company' => '', 'location' => '', 'summary' => ''], 'document' => array_merge(array_fill_keys(ResumeDocument::CONTACT, ''), array_fill_keys(array_keys(ResumeDocument::SECTIONS), []))])]]]]])]);
        $this->actingAs($admin)->postJson('/pmwayadmin/ai/feature-connection/resume_extract')->assertOk()->assertJsonPath('code', 'PROVIDER_AUTH_FAILED')->assertDontSee('private upstream detail')->assertDontSee('synthetic-extraction-key');
        // An explicit diagnostic must respect the shared cooldown after an authentication failure.
        $this->postJson('/pmwayadmin/ai/feature-connection/resume_extract')->assertOk()
            ->assertJsonPath('connected', false)->assertJsonPath('code', 'PROVIDER_AUTH_FAILED');
        Http::assertSentCount(1);
        $this->assertDatabaseCount('ai_requests', 1);
        $this->travel(61)->seconds(); // The guard's default Retry-After is 60 seconds.
        $this->postJson('/pmwayadmin/ai/feature-connection/resume_extract')->assertOk()
            ->assertJsonPath('connected', true)->assertJsonPath('code', 'OPERATION_VERIFIED');
        Http::assertSentCount(2);
        $this->assertDatabaseCount('ai_requests', 2);
        $this->assertSame(0, DB::table('ai_requests')->whereNotNull('user_id')->count());
        Http::assertSent(fn ($request) => $request->hasHeader('Authorization', 'Bearer synthetic-extraction-key') && $request['model'] === 'gpt-4.1-mini' && $request['max_output_tokens'] === 3000 && $request['text']['format']['schema'] === CvExtractionService::templateSchema());
        $this->assertDatabaseHas('ai_requests', ['feature_code' => 'resume_extract', 'subject_type' => 'workspace_credential_test', 'user_id' => null, 'status' => 'failed', 'error_code' => 'PROVIDER_AUTH_FAILED']);
        $this->assertDatabaseHas('ai_requests', ['feature_code' => 'resume_extract', 'subject_type' => 'workspace_credential_test', 'user_id' => null, 'status' => 'completed']);
    }
}
