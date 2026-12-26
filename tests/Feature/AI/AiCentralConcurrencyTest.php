<?php

namespace Tests\Feature\AI;

use App\Domain\AI\Services\AiMemberConcurrency;
use App\Domain\AI\Support\AiFailure;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Tests\TestCase;

final class AiCentralConcurrencyTest extends TestCase
{
    use RefreshDatabase;

    public function test_central_policy_save_is_versioned_and_rejects_stale_or_invalid_edits(): void
    {
        config(['pm-ai.hard_chat_concurrent' => 3]);
        $admin = User::factory()->create(['is_admin' => true, 'status' => 'active', 'email_verified_at' => now()]);
        $member = User::factory()->create(['is_admin' => false]);
        $settings = AiMemberConcurrency::settings();
        $data = ['revision' => $settings['revision'], 'limits' => ['free' => 1, 'plus' => 2, 'pro' => 3]];
        $this->actingAs($member)->putJson('/pmwayadmin/ai/concurrency/plans', $data)->assertForbidden();
        $this->actingAs($admin)->putJson('/pmwayadmin/ai/concurrency/plans', [...$data, 'limits' => ['free' => 1, 'plus' => 4, 'pro' => 3]])->assertUnprocessable();
        $this->putJson('/pmwayadmin/ai/concurrency/plans', $data)->assertOk();
        $this->assertSame($data['limits'], AiMemberConcurrency::settings()['limits']);
        $this->putJson('/pmwayadmin/ai/concurrency/plans', $data)->assertUnprocessable();
        $this->postJson('/pmwayadmin/ai/chat-limits/policies', [])->assertStatus(410);
        $this->postJson('/pmwayadmin/ai/chat-limits/overrides', [])->assertStatus(410);
    }

    public function test_concurrency_counts_pending_across_features_and_ignores_completed_requests_and_other_members(): void
    {
        config(['pm-ai.hard_chat_concurrent' => 3]);
        $member = User::factory()->create();
        $other = User::factory()->create();
        DB::table('ai_chat_limit_policies')->insert([
            'plan_code' => 'plus', 'feature_scope' => AiMemberConcurrency::SCOPE, 'version' => 1,
            'enabled' => true, 'active_from_utc' => now()->subMinute(), 'max_concurrent' => 2,
            'max_daily' => 0, 'max_cycle' => 0, 'max_per_conversation' => 0, 'max_cycle_tokens' => null,
            'created_at' => now(), 'updated_at' => now(),
        ]);
        $insert = fn ($user, $feature, $status) => DB::table('ai_requests')->insertGetId([
            'user_id' => $user->id, 'feature_code' => $feature, 'status' => $status,
            'request_uuid' => (string) Str::uuid(), 'model' => 'test-model', 'payload_encrypted' => 'test',
            'created_at' => now(), 'updated_at' => now(),
        ]);
        $insert($member, 'pmp_explain', 'completed');
        $insert($other, 'resume_rewrite', 'running');
        $first = $insert($member, 'lesson_ai_assistant', 'queued');
        $this->assertSame(1, AiMemberConcurrency::pending($member->id));
        AiMemberConcurrency::assertAvailable($member->id, 'plus');
        $insert($member, 'resume_extract', 'provider_status_unknown');
        try {
            AiMemberConcurrency::assertAvailable($member->id, 'plus');
            $this->fail('Shared limit must deny another operation.');
        } catch (AiFailure $failure) {
            $this->assertSame('AI_CONCURRENT_LIMIT', $failure->safeCode);
        }
        DB::table('ai_requests')->where('id', $first)->update(['status' => 'completed']);
        AiMemberConcurrency::assertAvailable($member->id, 'plus');
        $this->assertSame(1, AiMemberConcurrency::pending($member->id));
    }
}
