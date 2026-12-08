<?php

namespace Tests\Feature\AI;

use App\Domain\AI\Services\AiEditorialService;
use App\Domain\AI\Support\AiFailure;
use App\Domain\DailyChallenge\Services\DailyChallengeGenerationBrief;
use App\Domain\DailyChallenge\Services\WorkspaceRules;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Crypt;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

final class DailyChallengeKeywordRotationTest extends TestCase
{
    use RefreshDatabase;

    private function rules(string $topics = "Procurement\nCost Management", int $cooldown = 7): void
    {
        DB::table('daily_challenge_settings')->where('id', 1)->update([
            'workspace_rules' => json_encode(array_replace(WorkspaceRules::defaults(), [
                'topics' => $topics, 'keywords' => 'Hybrid, hybrid', 'cooldown' => $cooldown, 'cover_enabled' => false,
            ])),
        ]);
    }

    private function scenario(string $date, string $focus, string $title): void
    {
        DB::table('scenarios')->insert([
            'slug' => 'keyword-rotation-'.$date, 'title' => $title, 'summary' => 'A decision is required.',
            'situation' => 'The team faces a delay.', 'known_facts' => json_encode(['A deadline exists']),
            'topics' => json_encode([$focus]), 'focus' => $focus, 'status' => 'closed',
            'daily_slot' => $date, 'published_at' => Carbon::parse($date, 'Asia/Dhaka')->utc(),
            'created_at' => now(), 'updated_at' => now(),
        ]);
    }

    public function test_legacy_keyword_in_title_cools_down_even_with_a_different_focus(): void
    {
        $this->rules();
        $this->scenario('2026-12-05', 'Planning', 'A HYBRID delivery dilemma');
        $brief = app(DailyChallengeGenerationBrief::class)->forDate('2026-12-06');
        $this->assertContains($brief['primary_topic'], ['Procurement', 'Cost Management']);
        $this->assertSame([], $brief['keywords']);
        $this->assertSame(['Hybrid'], $brief['excluded_keywords']);
    }

    public function test_keyword_returns_after_cooldown_and_is_not_used_every_day(): void
    {
        $this->rules('Procurement');
        $this->scenario('2026-12-01', 'Hybrid', 'Hybrid delivery');
        $service = app(DailyChallengeGenerationBrief::class);
        $this->assertSame('Procurement', $service->forDate('2026-12-02')['primary_topic']);
        $this->scenario('2026-12-08', 'Procurement', 'Supplier contract');
        $brief = $service->forDate('2026-12-09');
        $this->assertSame('Hybrid', $brief['primary_topic']);
        $this->assertSame(['Hybrid'], $brief['keywords']);
        $this->assertSame([], $brief['excluded_keywords']);
    }

    public function test_all_used_topics_hold_generation_instead_of_repeating_keyword(): void
    {
        $this->rules('Procurement');
        $this->scenario('2026-12-04', 'Hybrid', 'Hybrid delivery');
        $this->scenario('2026-12-05', 'Procurement', 'Supplier contract');
        try {
            app(DailyChallengeGenerationBrief::class)->forDate('2026-12-06');
            $this->fail('Cooldown must not be bypassed.');
        } catch (AiFailure $failure) {
            $this->assertSame('TOPIC_COOLDOWN', $failure->safeCode);
        }
    }

    public function test_old_scheduled_draft_with_repeated_keyword_is_held_for_review(): void
    {
        $this->travelTo(Carbon::parse('2026-12-06 09:00:00', 'Asia/Dhaka'));
        config(['pm-ai.enabled' => true, 'pm-ai.editorial_enabled' => true]);
        $this->rules();
        DB::table('daily_challenge_settings')->where('id', 1)->update(['enabled' => true, 'auto_publish' => true]);
        $this->scenario('2026-12-05', 'Planning', 'Hybrid delivery');
        $id = DB::table('ai_editorial_drafts')->insertGetId([
            'feature' => 'scenario_generate', 'slot_key' => 'daily-scenario:2026-12-06', 'status' => 'scheduled',
            'publication_at' => now()->subHour(), 'payload_encrypted' => Crypt::encryptString(json_encode(['title' => 'Another hybrid scenario'])),
            'created_at' => now(), 'updated_at' => now(),
        ]);
        $this->assertNull(app(AiEditorialService::class)->publishAutomatedScenario($id));
        $this->assertDatabaseHas('ai_editorial_drafts', ['id' => $id, 'status' => 'pending_review']);
        $this->assertDatabaseMissing('scenarios', ['daily_slot' => '2026-12-06']);
    }

    public function test_keyword_matching_uses_complete_words_and_normalized_phrases(): void
    {
        $this->assertSame(['Hybrid', 'Risk management'], WorkspaceRules::matchingKeywords(
            ['Hybrid', 'Risk management', 'Cost'], ['title' => 'HYBRID delivery', 'topics' => ['risk_management', 'costly']],
        ));
    }
    public function test_test_batch_does_not_reuse_a_cooling_topic(): void
    {
        $this->rules('Procurement');
        $this->scenario('2026-12-04', 'Hybrid', 'Hybrid delivery');
        $this->scenario('2026-12-05', 'Procurement', 'Supplier contract');
        try {
            app(DailyChallengeGenerationBrief::class)->forTests('2026-12-06', 1);
            $this->fail('Private testing must not bypass cooldown.');
        } catch (AiFailure $failure) {
            $this->assertSame('TOPIC_COOLDOWN', $failure->safeCode);
        }
    }

    public function test_test_batch_cannot_repeat_a_topic_within_the_batch(): void
    {
        $this->rules('Procurement');
        try {
            app(DailyChallengeGenerationBrief::class)->forTests('2026-12-06', 3);
            $this->fail('Batch must contain distinct available topics.');
        } catch (AiFailure $failure) {
            $this->assertSame('TOPIC_COOLDOWN', $failure->safeCode);
        }
    }

    public function test_private_draft_reserves_keyword_even_when_not_published(): void
    {
        $this->travelTo(Carbon::parse('2026-12-06 09:00:00', 'Asia/Dhaka'));
        $this->rules();
        DB::table('ai_editorial_drafts')->insert([
            'feature'=>'scenario_generate', 'slot_key'=>'daily-test:reservation:1', 'status'=>'pending_review',
            'payload_encrypted'=>Crypt::encryptString(json_encode(['focus'=>'Hybrid'])),
            'created_at'=>now(), 'updated_at'=>now(),
        ]);
        $brief = app(DailyChallengeGenerationBrief::class)->forDate('2026-12-06');
        $this->assertNotSame('Hybrid', $brief['primary_topic']);
        $this->assertContains('Hybrid', $brief['excluded_keywords']);
    }

    public function test_retry_countdown_is_based_on_the_completed_attempt(): void
    {
        $attempt = (object) ['completed_at'=>'2026-12-06 03:00:00', 'updated_at'=>'2026-12-06 04:00:00'];
        $this->assertSame('03:30', AiEditorialService::retryAt($attempt, 1)->format('H:i'));
        $this->assertSame('06:00', AiEditorialService::retryAt($attempt, 3)->format('H:i'));
    }

    public function test_approved_draft_cannot_bypass_keyword_cooldown(): void
    {
        $this->travelTo(Carbon::parse('2026-12-06 09:00:00', 'Asia/Dhaka'));
        config(['pm-ai.enabled'=>true,'pm-ai.editorial_enabled'=>true]);
        $this->rules();
        DB::table('daily_challenge_settings')->where('id',1)->update(['enabled'=>true,'auto_publish'=>true]);
        $this->scenario('2026-12-05', 'Planning', 'Hybrid delivery');
        $id = DB::table('ai_editorial_drafts')->insertGetId([
            'feature'=>'scenario_generate','slot_key'=>'daily-scenario:2026-12-06','status'=>'approved',
            'publication_at'=>now()->subHour(),'payload_encrypted'=>Crypt::encryptString(json_encode(['focus'=>'Procurement','title'=>'A hybrid contract'])),
            'created_at'=>now(),'updated_at'=>now(),
        ]);
        $this->assertNull(app(AiEditorialService::class)->publishAutomatedScenario($id));
        $this->assertDatabaseHas('ai_editorial_drafts',['id'=>$id,'status'=>'pending_review']);
        $this->assertDatabaseMissing('scenarios',['daily_slot'=>'2026-12-06']);
    }

}
