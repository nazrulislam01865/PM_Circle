<?php

namespace Tests\Feature\AI;

use App\Domain\AI\Contracts\AiProvider;
use App\Domain\AI\Services\AiCreditService;
use App\Domain\AI\Services\AiExecutionService;
use App\Domain\AI\Services\AiMemberPeriodLimits;
use App\Domain\Billing\Queries\ModuleAccess;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Queue;
use Illuminate\Support\Str;
use PHPUnit\Framework\Attributes\DataProvider;
use Tests\TestCase;

final class MemberAllowanceRolloverTest extends TestCase
{
    use RefreshDatabase;

    public static function windows(): array
    {
        return [
            'ordinary local midnight' => ['day', '2026-12-23'],
            'Sunday to Monday' => ['week', '2026-12-21'],
            'December to January' => ['month', '2027-01-01'],
        ];
    }

    #[DataProvider('windows')]
    public function test_inflight_exam_response_keeps_its_original_bucket_and_is_charged_only_once(string $period, string $localStart): void
    {
        $boundary = Carbon::parse($localStart.' 00:00:00', 'Asia/Dhaka')->utc();
        $this->travelTo($boundary->copy()->subSecond());
        Queue::fake();
        Http::preventStrayRequests();
        config(['pm-ai.enabled' => true, 'pm-ai.allowed_models' => ['gpt-5-nano'],
            'pm-ai.api_key' => 'offline-fixture', 'pm-ai.global_daily_budget_usd' => 10,
            'pmwaypoint.release_stage' => 'free']);
        $this->artisan('pm-ai:setup-pmp-chat', ['--input-rate' => '0.40', '--cached-rate' => '0.10',
            '--output-rate' => '1.60', '--explain-credits' => '2', '--followup-credits' => '1'])->assertExitCode(0);
        $admin = User::factory()->create(['is_admin' => true]);
        $member = User::factory()->create(['onboarding_step' => 3]);
        $matrix = ModuleAccess::baseline();
        foreach (['release_pmp', 'exam_browse', 'exam_review', 'exam_ai'] as $key) $matrix[$key][0] = true;
        $matrix['exam_practice'][0] = [1];
        DB::table('membership_module_access')->where('id', 1)->update(['published' => json_encode($matrix, JSON_THROW_ON_ERROR)]);
        app(ModuleAccess::class)->forget();
        $wallet = app(AiCreditService::class);
        $wallet->grant($member->id, 'fixture', 'rollover-member', 5, now()->addWeek());
        // Initialize any configured one-time starter grant separately from request accounting.
        app(\App\Domain\AI\Services\AiMemberAllowance::class)->sync($member);
        $opening = $wallet->balance($member->id)['available'];
        $openingGrants = DB::table('ai_credit_grants')->where('user_id', $member->id)->count();
        $this->actingAs($admin)->putJson('/pmwayadmin/ai/usage-management/request-allowances', [
            'feature' => 'group:pmp', 'period' => $period, 'responses' => 1, 'output_tokens' => 5000,
            'enabled' => true, 'reason' => 'Synthetic calendar rollover test.',
        ])->assertOk();
        [$attempt, $question] = $this->completedQuestion($member);
        $help = "/exams/pmp/attempts/{$attempt}/questions/{$question}/ai-help";
        $firstInput = ['client_request_key' => (string) Str::uuid(), 'accepted_max_credits' => 2];
        $first = $this->actingAs($member)->postJson($help, $firstInput)->assertAccepted()->json();
        $id = (int) DB::table('ai_requests')->where('request_uuid', $first['request_id'])->value('id');
        $this->assertDatabaseHas('ai_requests', ['id' => $id, 'status' => 'queued',
            'created_at' => $boundary->copy()->subSecond()->toDateTimeString()]);
        $this->assertSame(['available' => $opening - 2, 'reserved' => 2, 'spent_lifetime' => 0], $wallet->balance($member->id));

        $provider = new class implements AiProvider {
            public int $calls = 0;
            public function generate(string $model, string $instructions, array $context, array $schema, int $maxOutputTokens, bool $useExternalModeration = true): array
            {
                $this->calls++;
                $field = isset($schema['properties']['explanation']) ? 'explanation' : 'answer';
                return ['id' => 'offline-'.$this->calls, 'model' => $model,
                    'result' => [$field => 'Review the change impact.', 'nextStep' => null],
                    'input_tokens' => 30, 'output_tokens' => 10, 'cached_tokens' => 0];
            }
        };
        $this->app->instance(AiProvider::class, $provider);
        $this->travelTo($boundary);
        // New-period room is not reduced by the previous period's pending output hold.
        AiMemberPeriodLimits::admit($member->id, 'free', 'pmp_followup', 1, $room);
        $this->assertSame(5000, $room['remaining']);
        $worker = app(AiExecutionService::class);
        $worker->execute($id);
        $worker->execute($id); // duplicate queue delivery after rollover
        $this->postJson($help, $firstInput)->assertOk()->assertJsonPath('request_id', $first['request_id']);
        $this->assertSame(1, $provider->calls);
        $this->assertSame(['available' => $opening - 2, 'reserved' => 0, 'spent_lifetime' => 2], $wallet->balance($member->id));
        AiMemberPeriodLimits::admit($member->id, 'free', 'pmp_followup', 1, $room);
        $this->assertSame(5000, $room['remaining']); // settlement belongs to the original period too
        $follow = '/ai/conversations/'.$first['conversation_id'].'/messages';
        $nextInput = ['client_request_key' => (string) Str::uuid(), 'message' => 'What should I do next?', 'accepted_max_credits' => 1];
        $second = $this->postJson($follow, $nextInput)->assertAccepted()->json();
        $secondId = (int) DB::table('ai_requests')->where('request_uuid', $second['request_id'])->value('id');
        $worker->execute($secondId);
        $this->assertDatabaseHas('ai_requests', ['id' => $secondId, 'status' => 'completed']);
        $this->postJson($follow, [...$nextInput, 'client_request_key' => (string) Str::uuid()])
            ->assertStatus(429)->assertJsonPath('code', 'MEMBER_PERIOD_LIMIT_REACHED');
        $this->assertSame(2, $provider->calls);
        $this->assertDatabaseCount('ai_request_allocations', 2);
        $this->assertDatabaseCount('ai_requests', 2);
        $this->assertSame(['available' => $opening - 3, 'reserved' => 0, 'spent_lifetime' => 3], $wallet->balance($member->id));
        $this->assertSame($openingGrants, DB::table('ai_credit_grants')->where('user_id', $member->id)->count());
        Http::assertNothingSent();
    }

    private function completedQuestion(User $member): array
    {
        $question = DB::table('pmp_exam_questions')->insertGetId([
            'code' => 'QA-ROLLOVER', 'domain' => 'People', 'difficulty' => 'Moderate',
            'prompt' => 'A project requirement changed. What is the next step?',
            'options' => json_encode(['A' => 'Ignore', 'B' => 'Evaluate', 'C' => 'Delay', 'D' => 'Cancel']),
            'correct_option' => 'B', 'explanation' => 'Assess the change impact.',
            'is_active' => true, 'created_at' => now(), 'updated_at' => now()]);
        $attempt = DB::table('pmp_exam_attempts')->insertGetId([
            'user_id' => $member->id, 'status' => 'completed', 'question_ids' => json_encode([$question]),
            'total_questions' => 1, 'correct_count' => 0, 'started_at' => now()->subMinutes(5),
            'expires_at' => now()->addHour(), 'finished_at' => now(), 'created_at' => now(), 'updated_at' => now()]);
        DB::table('pmp_exam_attempt_answers')->insert(['attempt_id' => $attempt, 'question_id' => $question,
            'choice' => 'A', 'created_at' => now(), 'updated_at' => now()]);
        return [$attempt, $question];
    }
}
