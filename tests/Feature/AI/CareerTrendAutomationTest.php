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
}
