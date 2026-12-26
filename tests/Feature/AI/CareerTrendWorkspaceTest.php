<?php

namespace Tests\Feature\AI;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Crypt;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Queue;
use Tests\TestCase;

final class CareerTrendWorkspaceTest extends TestCase
{
    use RefreshDatabase;

    public function test_lists_are_admin_only_paginated_and_trend_scoped(): void
    {
        $admin = User::factory()->create(['is_admin' => true]);
        $member = User::factory()->create(['is_admin' => false]);
        $url = '/pmwayadmin/ai/insights/drafts';
        $this->actingAs($member)->getJson($url)->assertForbidden();
        $this->getJson($url.'/source-readiness')->assertForbidden();
        for ($i = 0; $i < 17; $i++) {
            DB::table('ai_editorial_drafts')->insert([
                'feature' => 'trend_draft', 'slot_key' => 'trend:'.$i, 'status' => 'pending_review',
                'payload_encrypted' => Crypt::encryptString(json_encode(['title' => 'Report '.$i])),
                'created_at' => now(), 'updated_at' => now(),
            ]);
        }
        foreach (['scenario_generate', 'trend_draft'] as $feature) {
            DB::table('ai_editorial_drafts')->insert(['feature' => $feature, 'slot_key' => 'test:failed', 'status' => 'failed', 'created_at' => now(), 'updated_at' => now()]);
        }
        $this->actingAs($admin)->getJson($url)->assertOk()->assertJsonCount(15, 'data')->assertJsonPath('data.0.title', 'Report 16')->assertJsonMissingPath('data.0.payload_encrypted');
        $this->getJson($url.'?page=2')->assertOk()->assertJsonCount(2, 'data');
        $this->getJson($url.'?view=failed')->assertOk()->assertJsonCount(1, 'data');
        $this->getJson($url.'?view=history')->assertOk()->assertJsonCount(0, 'data');
    }

    public function test_generation_respects_feature_gate_and_reuses_existing_slot(): void
    {
        Queue::fake();
        $settings = array_replace(\App\Domain\Careers\Services\CareerTrendSettings::defaults(), ['automatic_research'=>false]);
        DB::table('career_trend_settings')->where('id',1)->update(['settings'=>json_encode($settings)]);
        $admin = User::factory()->create(['is_admin' => true]);
        $url = '/pmwayadmin/ai/insights/drafts';
        $data = ['automatic' => true, 'source_ids' => [], 'slot_key' => 'trend:test-idempotency'];
        $this->actingAs($admin)->getJson($url.'/source-readiness')->assertOk()->assertJsonPath('available', 0);
        config()->set('pm-ai.enabled', false);
        $this->postJson($url, $data)->assertStatus(503)->assertJsonPath('code', 'FEATURE_DISABLED');
        $this->assertDatabaseMissing('ai_editorial_drafts', ['feature' => 'trend_draft', 'slot_key' => $data['slot_key']]);
        $id = DB::table('ai_editorial_drafts')->insertGetId(['feature' => 'trend_draft', 'slot_key' => $data['slot_key'], 'status' => 'queued', 'created_at' => now(), 'updated_at' => now()]);
        config()->set('pm-ai.enabled', true);
        config()->set('pm-ai.editorial_enabled', true);
        $this->postJson($url, $data)->assertStatus(202)->assertJsonPath('draft_id', $id);
        Queue::assertNothingPushed();
    }
    public function test_release_requires_approval_and_admin_and_is_not_repeatable(): void
    {
        $admin = User::factory()->create(['is_admin'=>true]);
        $member = User::factory()->create(['is_admin'=>false]);
        $settings = array_replace(\App\Domain\Careers\Services\CareerTrendSettings::defaults(), ['cover_enabled' => false]);
        DB::table('career_trend_settings')->where('id',1)->update(['settings'=>json_encode($settings)]);
        $source = DB::table('trend_sources')->insertGetId([
            'canonical_url'=>'https://example.org/release-evidence','publisher'=>'Example','published_at'=>now()->subDay(),
            'content_hash'=>hash('sha256','Evidence'),'rights_status'=>'verified','excerpt_encrypted'=>Crypt::encryptString('Evidence'),
            'verified_by'=>$admin->id,'created_at'=>now(),'updated_at'=>now(),
        ]);
        $content = ['title'=>'Release test report','summary'=>'Summary','body_markdown'=>'Evidence summary','source_urls'=>['https://example.org/release-evidence']];
        $draft = DB::table('ai_editorial_drafts')->insertGetId([
            'feature'=>'trend_draft','slot_key'=>'trend-scheduled:release-test','status'=>'pending_review','publication_at'=>now()->addDay(),
            'payload_encrypted'=>Crypt::encryptString(json_encode($content)),'source_refs_json'=>json_encode([$source]),'created_at'=>now(),'updated_at'=>now(),
        ]);
        $url = "/pmwayadmin/ai/insights/drafts/{$draft}/release";
        $reason = ['reason'=>'Administrator checked evidence'];
        $this->actingAs($member)->postJson($url,$reason)->assertForbidden();
        $this->actingAs($admin)->postJson($url,$reason)->assertStatus(409)->assertJsonPath('code','DRAFT_NOT_APPROVED');
        $this->postJson("/pmwayadmin/ai/editorial/{$draft}/approve",$reason)->assertOk();
        $this->postJson("/pmwayadmin/ai/editorial/{$draft}/publish",$reason)->assertStatus(409)->assertJsonPath('code','PUBLICATION_NOT_DUE');
        $this->postJson($url,$reason)->assertOk()->assertJsonPath('status','published');
        $this->postJson($url,$reason)->assertStatus(409);
        $this->assertSame(1,DB::table('trend_articles')->where('title',$content['title'])->count());
        $this->assertDatabaseHas('ai_editorial_drafts',['id'=>$draft,'status'=>'published']);
        $this->assertDatabaseHas('ai_audit_events',['action'=>'career_trends.release','actor_id'=>$admin->id]);
    }

    public function test_duplicate_check_uses_complete_values_and_excludes_current_draft(): void
    {
        $history = app(\App\Domain\AI\Services\EditorialHistory::class);
        $long = str_repeat('A detailed evidence-based observation. ', 20);
        $content = ['title'=>'Current report', 'summary'=>$long];
        $id = DB::table('ai_editorial_drafts')->insertGetId([
            'feature'=>'trend_draft','slot_key'=>'trend:current','status'=>'pending_review',
            'payload_encrypted'=>Crypt::encryptString(json_encode($content)), 'created_at'=>now(),'updated_at'=>now(),
        ]);
        $this->assertSame([], $history->trendDuplicates($content, 90, $id));
        $other = DB::table('ai_editorial_drafts')->insertGetId([
            'feature'=>'trend_draft','slot_key'=>'trend:other','status'=>'pending_review',
            'payload_encrypted'=>Crypt::encryptString(json_encode(['title'=>'Another report','summary'=>$long])), 'created_at'=>now(),'updated_at'=>now(),
        ]);
        $this->assertSame(['summary'], $history->trendDuplicates($content, 90, $id));
        $this->assertSame([], $history->trendDuplicates($content, 90, $id, true));
        $admin = User::factory()->create(['is_admin' => true]);
        $this->actingAs($admin)->getJson('/pmwayadmin/ai/editorial/'.$id)->assertOk()->assertJsonPath('duplicate_fields', []);
        DB::table('ai_editorial_drafts')->where('id',$other)->update(['status'=>'approved']);
        $this->getJson('/pmwayadmin/ai/editorial/'.$id)->assertOk()->assertJsonPath('duplicate_fields', ['summary']);
        $this->assertSame(['summary'], $history->trendDuplicates($content, 90, $id, true));
        $this->assertSame([], $history->trendDuplicates(['title'=>'Current report','summary'=>$long.' A genuinely distinct ending.'], 90, $id, true));
        $this->assertSame(['title'], $history::trendMatch(['title'=>'PROJECT MANAGEMENT!','summary'=>'New evidence'], ['title'=>'Project management','summary'=>'Different evidence']));
    }

}
