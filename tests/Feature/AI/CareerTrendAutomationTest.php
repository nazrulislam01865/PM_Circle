<?php

namespace Tests\Feature\AI;

use App\Domain\Careers\Services\CareerTrendSettings;
use App\Domain\DailyChallenge\Services\DailyChallengeGenerationBrief;
use App\Domain\DailyChallenge\Services\WorkspaceRules;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Crypt;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Queue;
use Tests\TestCase;

final class CareerTrendAutomationTest extends TestCase
{
    use RefreshDatabase;

    public function test_scheduler_holds_when_sources_are_missing_and_only_releases_approved_due_reports(): void
    {
        $this->travelTo(Carbon::parse('2026-12-03 08:00:00', 'Asia/Dhaka'));
        config(['pm-ai.enabled' => true, 'pm-ai.editorial_enabled' => true]);
        Queue::fake();
        $settings = array_replace(CareerTrendSettings::defaults(), ['automation_enabled' => true, 'frequency' => 'daily', 'lead_hours' => '12']);
        DB::table('career_trend_settings')->where('id', 1)->update(['settings' => json_encode($settings)]);
        $admin = User::factory()->create(['is_admin' => true, 'status' => 'active', 'email_verified_at' => now()]);
        $source = DB::table('trend_sources')->insertGetId([
            'canonical_url' => 'https://example.org/verified-report', 'publisher' => 'Verified report',
            'published_at' => now()->subDays(2), 'content_hash' => hash('sha256', 'test evidence'),
            'rights_status' => 'verified', 'excerpt_encrypted' => Crypt::encryptString('Test evidence'),
            'verified_by' => $admin->id, 'created_at' => now(), 'updated_at' => now(),
        ]);
        $content = ['title' => 'Scheduled report fixture', 'summary' => 'Summary', 'body_markdown' => 'Evidence summary', 'source_urls' => ['https://example.org/verified-report']];
        $draft = DB::table('ai_editorial_drafts')->insertGetId([
            'feature' => 'trend_draft', 'slot_key' => 'trend-scheduled:2026-12-03', 'status' => 'approved',
            'publication_at' => now()->addHour(), 'reviewed_by' => $admin->id,
            'source_refs_json' => json_encode([$source]), 'payload_encrypted' => Crypt::encryptString(json_encode($content)),
            'created_at' => now(), 'updated_at' => now(),
        ]);
        $this->artisan('ai:prepare-trends')->assertSuccessful();
        $this->assertDatabaseHas('ai_editorial_drafts', ['id' => $draft, 'status' => 'approved']);
        $this->travel(2)->hours();
        $this->artisan('ai:prepare-trends')->assertSuccessful();
        $this->artisan('ai:prepare-trends')->assertSuccessful();
        $this->assertDatabaseHas('ai_editorial_drafts', ['id' => $draft, 'status' => 'published']);
        $this->assertSame(1, DB::table('trend_articles')->where('title', $content['title'])->count());
        Queue::assertNothingPushed();
        // The next draft window opens at 21:00, but one verified source is insufficient.
        $this->travelTo(Carbon::parse('2026-12-03 21:00:00', 'Asia/Dhaka'));
        $this->artisan('ai:prepare-trends')->expectsOutputToContain('INSUFFICIENT_SOURCES')->assertSuccessful();
        $this->assertDatabaseMissing('ai_editorial_drafts', ['slot_key' => 'trend-scheduled:2026-12-04']);
        Queue::assertNothingPushed();
    }

    public function test_keyword_guidance_is_persistent_and_does_not_require_topic_rotation(): void
    {
        $rules = array_replace(WorkspaceRules::defaults(), ['topics' => '', 'keywords' => 'Risk management, Communication, risk management']);
        DB::table('daily_challenge_settings')->where('id', 1)->update(['workspace_rules' => json_encode($rules)]);
        $brief = app(DailyChallengeGenerationBrief::class);
        foreach (['2026-12-03', '2026-12-04'] as $date) {
            $result = $brief->forDate($date);
            $this->assertSame(['Risk management', 'Communication'], $result['keywords']);
            $this->assertNull($result['primary_topic']);
            $this->assertNull($result['primary_domain']);
            $this->assertTrue($result['enforce_approved_tags']);
        }
    }

    public function test_keyword_source_selection_prefers_relevant_verified_excerpts_without_rotating(): void
    {
        $this->travelTo(Carbon::parse('2026-12-04 10:00:00', 'Asia/Dhaka'));
        $admin = User::factory()->create(['is_admin' => true]);
        $insert = function (string $excerpt, int $hours, string $rights = 'verified') use ($admin): int {
            return DB::table('trend_sources')->insertGetId([
                'canonical_url' => 'https://example.org/'.hash('sha256', $excerpt), 'publisher' => 'Verified report',
                'published_at' => now()->subHours($hours), 'content_hash' => hash('sha256', $excerpt),
                'rights_status' => $rights, 'excerpt_encrypted' => Crypt::encryptString($excerpt),
                'verified_by' => $admin->id, 'created_at' => now(), 'updated_at' => now(),
            ]);
        };
        for ($i = 1; $i <= 9; $i++) $insert('Unrelated evidence '.$i, $i);
        $relevant = $insert('RISK management and communication evidence', 12);
        $unverified = $insert('Risk management and communication unverified', 1, 'pending');
        $old = $insert('Risk management and communication old evidence', 200);
        $selector = app(\App\Domain\Careers\Services\CareerTrendSourceSelector::class);
        $settings = array_replace(CareerTrendSettings::defaults(), ['keywords' => 'Risk management, Communication']);
        $selected = $selector->select($settings);
        $this->assertSame($relevant, (int) $selected[0]);
        $this->assertCount(8, $selected);
        $this->assertNotContains($unverified, $selected);
        $this->assertNotContains($old, $selected);
        $this->assertSame($selected, $selector->select($settings));
        $this->assertNotContains($relevant, $selector->select(array_replace($settings, ['keywords' => ''])));
    }

    public function test_recent_editorial_history_includes_published_and_pending_content(): void
    {
        $admin = User::factory()->create(['is_admin' => true]);
        DB::table('scenarios')->insert([
            'slug' => 'keyword-history-scenario', 'title' => 'Vendor misses a milestone', 'summary' => 'A delayed procurement decision',
            'situation' => 'The supplier cannot meet the deadline.', 'known_facts' => json_encode(['A deadline exists']),
            'topics' => json_encode(['Risk']), 'focus' => 'Risk management', 'status' => 'closed',
            'daily_slot' => now('Asia/Dhaka')->subDay()->toDateString(), 'published_at' => now()->subDay(),
            'created_at' => now(), 'updated_at' => now(),
        ]);
        DB::table('trend_articles')->insert([
            'slug' => 'keyword-history-trend', 'title' => 'Hiring signals', 'summary' => 'Hiring evidence about risk roles',
            'body_markdown' => 'Evidence about risk roles and employer requirements.', 'status' => 'published',
            'approved_by' => $admin->id, 'published_at' => now(), 'created_at' => now(), 'updated_at' => now(),
        ]);
        foreach (['scenario_generate', 'trend_draft'] as $feature) {
            DB::table('ai_editorial_drafts')->insert([
                'feature' => $feature, 'slot_key' => 'keyword-history:'.$feature, 'status' => 'pending_review',
                'payload_encrypted' => Crypt::encryptString(json_encode(['title' => 'Pending '.$feature, 'summary' => 'A different angle', 'situation' => 'A new decision', 'learner_prompt' => 'What should the team do?'])),
                'created_at' => now(), 'updated_at' => now(),
            ]);
        }
        $history = app(\App\Domain\AI\Services\EditorialHistory::class);
        $scenario = $history->scenarios();
        $this->assertContains('Vendor misses a milestone', $scenario['recent_titles_to_avoid']);
        $this->assertContains('Pending scenario_generate', $scenario['recent_titles_to_avoid']);
        $this->assertContains('Risk management', array_column($scenario['recent_content_to_avoid'], 'focus'));
        $this->assertTrue(\App\Domain\AI\Services\EditorialHistory::repeatsSummary('A DELAYED procurement decision!', $scenario['recent_content_to_avoid']));
        $this->assertFalse(\App\Domain\AI\Services\EditorialHistory::repeatsSummary('A new risk decision', $scenario['recent_content_to_avoid']));
        $trend = $history->trends();
        $this->assertContains('Pending trend_draft', $trend['recent_titles_to_avoid']);
        $this->assertContains('Evidence about risk roles and employer requirements.', array_column($trend['recent_content_to_avoid'], 'body_excerpt'));
    }

}
