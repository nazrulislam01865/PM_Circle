<?php

namespace Tests\Feature\Exam;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Http;
use Tests\TestCase;

final class PmpPersonalDashboardTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->withoutVite();
        config()->set('pmwaypoint.temporary_paid_access_enabled', true);
        // Legacy AI assertions must not depend on the developer's gateway .env setting.
        config()->set('pm-ai.enabled', false);
        config()->set('pm-pmp.ai_help_enabled', false);
        // Small isolated question bank: keep the real admin-configured size checks active.
        app(\App\Services\Exam\PmpExamSettings::class)->update([
            'enabled' => true, 'full_question_count' => 1, 'shuffle_questions' => false,
        ]);
    }

    private function member(): User
    {
        $user = User::factory()->create(['onboarding_step' => 3]);
        DB::table('temporary_memberships')->insert([
            'user_id' => $user->id, 'plan_code' => 'plus', 'months' => 1, 'starts_at' => now(), 'ends_at' => now()->addMonthNoOverflow(),
            'created_at' => now(), 'updated_at' => now(),
        ]);
        return $user;
    }

    private function seedQuestions(int $count = 1): void
    {
        for ($i = 1; $i <= $count; $i++) {
            DB::table('pmp_exam_questions')->insert([
                'code' => "pmp-test-{$i}", 'domain' => $i === $count ? 'People' : 'Process',
                'difficulty' => 'Moderate', 'prompt' => "Question number {$i}?",
                'options' => json_encode(['A' => 'Option A', 'B' => 'Option B', 'C' => 'Option C', 'D' => 'Option D']),
                'correct_option' => 'B', 'explanation' => 'Option B is correct.',
                'is_active' => true, 'created_at' => now(), 'updated_at' => now(),
            ]);
        }
    }

    public function test_signed_in_eligible_member_enters_the_dashboard_not_the_public_page(): void
    {
        $this->actingAs($this->member())
            ->get('/exam-simulator/pmp/details')->assertRedirect('/exams/pmp/enter');
        $this->get('/exam-simulator/pmp/details?preview=1')->assertRedirect('/exams/pmp/enter');
        $this->get('/exams/pmp/enter')->assertRedirect('/exams/pmp');
        $free = User::factory()->create(['onboarding_step' => 3]);
        $this->actingAs($free)->get('/exam-simulator/pmp/details')->assertRedirect('/exams/pmp/enter');
        $this->get('/exams/pmp/enter')->assertRedirect('/exams/pmp');
        $this->get('/simulators')->assertRedirect('/exams/pmp/enter');
        $this->get('/exams/pmp')->assertForbidden()->assertInertia(fn (\Inertia\Testing\AssertableInertia $page) => $page->component('account/FeatureLocked')->where('sampleAvailable', true));
        $this->get('/exams/pmp/sample')->assertOk()->assertInertia(fn (\Inertia\Testing\AssertableInertia $page) => $page->component('exam/MemberSample'));
    }

    public function test_catalog_uses_the_existing_public_exam_url_while_pmp_details_remain_available(): void
    {
        $this->get('/exam-simulator/pmp')->assertInertia(fn (\Inertia\Testing\AssertableInertia $page) => $page
            ->component('exam/Browse')
            ->etc());
        $this->get('/simulators')->assertInertia(fn (\Inertia\Testing\AssertableInertia $page) => $page
            ->component('exam/Browse')
            ->etc());
    }

    public function test_only_guests_can_view_the_public_pmp_page(): void
    {
        $this->get('/exam-simulator/pmp/details')->assertInertia(fn (\Inertia\Testing\AssertableInertia $page) => $page
            ->component('exam/Public')
            ->etc());
    }

    public function test_every_new_mock_preserves_the_existing_attempt_and_saved_answer(): void
    {
        $member = $this->member();
        $this->seedQuestions();
        $first = $this->actingAs($member)->postJson('/exams/pmp/start')->assertOk()->json('takeUrl');
        $this->assertNotEmpty($first);
        $firstId = (int) basename($first);
        $questionId = (int) DB::table('pmp_exam_questions')->value('id');
        $this->putJson("/exams/pmp/attempts/{$firstId}/answer", [
            'questionId' => $questionId, 'choice' => 'B', 'marked' => true,
        ])->assertOk();

        $second = $this->postJson('/exams/pmp/start')->assertOk()->json('takeUrl');
        $secondId = (int) basename($second);
        $this->assertNotSame($firstId, $secondId);
        $this->assertDatabaseCount('pmp_exam_attempts', 2);
        $this->assertDatabaseHas('pmp_exam_attempt_answers', [
            'attempt_id' => $firstId, 'choice' => 'B', 'marked_for_review' => true,
        ]);
        $this->get("/exams/pmp/attempts/{$firstId}")->assertOk();
    }

    public function test_full_mock_rejects_a_question_bank_smaller_than_the_configured_size(): void
    {
        $member = $this->member();
        $this->seedQuestions();
        app(\App\Services\Exam\PmpExamSettings::class)->update(['full_question_count' => 2]);
        $this->actingAs($member)->postJson('/exams/pmp/start')->assertStatus(409);
        $this->assertDatabaseCount('pmp_exam_attempts', 0);
    }

    public function test_focused_practice_uses_at_most_fifteen_questions_from_the_selected_domain(): void
    {
        $member = $this->member();
        $this->seedQuestions(20);
        $url = $this->actingAs($member)->postJson('/exams/pmp/start', [
            'mode' => 'focused', 'domain' => 'Process',
        ])->assertOk()->json('takeUrl');
        $attempt = DB::table('pmp_exam_attempts')->where('id', (int) basename($url))->first();
        $this->assertSame(15, (int) $attempt->total_questions);
        $this->assertCount(15, json_decode($attempt->question_ids, true));
    }

    public function test_target_date_is_persisted_and_invalid_dates_are_rejected(): void
    {
        $user = $this->member();
        $date = now('Asia/Dhaka')->addMonth()->toDateString();
        $this->actingAs($user)->putJson('/exams/pmp/target-date', [
            'targetDate' => $date,
        ])->assertOk()->assertJsonPath('targetDate', $date);
        $this->assertDatabaseHas('profiles', ['user_id' => $user->id, 'pmp_target_exam_date' => $date]);
        $this->putJson('/exams/pmp/target-date', ['targetDate' => '2000-01-01'])
            ->assertUnprocessable()->assertJsonValidationErrors('targetDate');
    }

    public function test_review_is_owned_and_ai_help_is_disabled_without_configuration(): void
    {
        $owner = $this->member();
        $other = $this->member();
        $this->seedQuestions();
        $attemptUrl = $this->actingAs($owner)->postJson('/exams/pmp/start')->assertOk()->json('takeUrl');
        $attemptId = (int) basename($attemptUrl);
        $questionId = (int) DB::table('pmp_exam_questions')->value('id');
        $this->postJson("/exams/pmp/attempts/{$attemptId}/submit")->assertOk();
        $this->get("/exams/pmp/attempts/{$attemptId}/review")->assertOk();
        $this->postJson("/exams/pmp/attempts/{$attemptId}/questions/{$questionId}/ai-help")
            ->assertStatus(503);
        $this->actingAs($other)->get("/exams/pmp/attempts/{$attemptId}/review")->assertNotFound();
        $this->postJson("/exams/pmp/attempts/{$attemptId}/questions/{$questionId}/ai-help")
            ->assertNotFound();
    }
    public function test_new_ai_gateway_requires_explicit_member_confirmation(): void
    {
        config()->set('pm-ai.enabled', true);
        $owner = $this->member();
        $other = $this->member();
        $this->seedQuestions();
        $attemptUrl = $this->actingAs($owner)->postJson('/exams/pmp/start')->assertOk()->json('takeUrl');
        $attemptId = (int) basename($attemptUrl);
        $questionId = (int) DB::table('pmp_exam_questions')->value('id');
        $this->postJson("/exams/pmp/attempts/{$attemptId}/submit")->assertOk();

        // No silent credits or token reservations from an outdated one-click client.
        $this->postJson("/exams/pmp/attempts/{$attemptId}/questions/{$questionId}/ai-help")
            ->assertStatus(428)->assertJsonPath('code', 'AI_CONFIRMATION_REQUIRED');
        $this->assertDatabaseCount('ai_requests', 0);
        $this->assertDatabaseCount('ai_request_allocations', 0);

        // Ownership is enforced before the gateway consent check.
        $this->actingAs($other)
            ->postJson("/exams/pmp/attempts/{$attemptId}/questions/{$questionId}/ai-help")
            ->assertNotFound();
    }

    public function test_history_uses_a_member_scoped_cursor_and_bounded_pages(): void
    {
        $owner = $this->member();
        $other = $this->member();
        $this->seedQuestions();
        $questionId = DB::table('pmp_exam_questions')->value('id');
        for ($i = 0; $i < 43; $i++) {
            DB::table('pmp_exam_attempts')->insert([
                'user_id' => $owner->id, 'status' => 'completed',
                'question_ids' => json_encode([$questionId]), 'total_questions' => 1,
                'correct_count' => 0, 'started_at' => now()->subHours(2),
                'expires_at' => now()->subHour(), 'finished_at' => now()->subHour(),
                'created_at' => now(), 'updated_at' => now(),
            ]);
        }
        DB::table('pmp_exam_attempts')->insert([
            'user_id' => $other->id, 'status' => 'completed',
            'question_ids' => json_encode([$questionId]), 'total_questions' => 1,
            'correct_count' => 0, 'started_at' => now()->subHours(2),
            'expires_at' => now()->subHour(), 'finished_at' => now()->subHour(),
            'created_at' => now(), 'updated_at' => now(),
        ]);
        $this->actingAs($owner)->get('/exams/pmp')->assertOk();
        $lastId = (int) DB::table('pmp_exam_attempts')->where('user_id', $owner->id)
            ->orderByDesc('id')->skip(39)->value('id');
        $page = $this->getJson('/exams/pmp/history?before='.$lastId)->assertOk();
        $this->assertCount(3, $page->json('attempts'));
        $this->assertNull($page->json('nextCursor'));
        foreach ($page->json('attempts') as $attempt) {
            $this->assertDatabaseHas('pmp_exam_attempts', ['id' => $attempt['id'], 'user_id' => $owner->id]);
        }
    }

    public function test_retired_legacy_ai_help_cannot_spend_credits_when_gateway_is_disabled(): void
    {
        $owner = $this->member();
        $this->seedQuestions();
        config()->set('pm-pmp.ai_help_enabled', true);
        config()->set('pm-pmp.ai_api_key', 'test-only-key');
        config()->set('pm-pmp.initial_tokens.plus', 5000);
        Http::fake();
        $url = $this->actingAs($owner)->postJson('/exams/pmp/start')->assertOk()->json('takeUrl');
        $attemptId = (int) basename($url);
        $questionId = (int) DB::table('pmp_exam_questions')->value('id');
        $this->postJson("/exams/pmp/attempts/{$attemptId}/submit")->assertOk();
        for ($i = 0; $i < 2; $i++) {
            $this->postJson("/exams/pmp/attempts/{$attemptId}/questions/{$questionId}/ai-help")
                ->assertStatus(503)->assertJsonPath('code', 'FEATURE_DISABLED');
        }
        Http::assertNothingSent();
        $this->assertDatabaseCount('ai_requests', 0);
        $this->assertDatabaseCount('ai_request_allocations', 0);
        $this->assertDatabaseMissing('pmp_ai_credit_events', [
            'user_id' => $owner->id, 'kind' => 'question_explanation',
        ]);
    }

}
