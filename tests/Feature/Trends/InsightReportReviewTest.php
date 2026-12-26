<?php

namespace Tests\Feature\Trends;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Inertia\Testing\AssertableInertia;
use Tests\TestCase;

final class InsightReportReviewTest extends TestCase
{
    use RefreshDatabase;

    public function test_admin_can_delete_inactive_drafts_but_not_active_work_and_review_is_a_page(): void
    {
        $this->withoutVite();
        $admin = User::factory()->create(['is_admin' => true, 'status' => 'active', 'email_verified_at' => now()]);
        $member = User::factory()->create(['is_admin' => false, 'status' => 'active', 'email_verified_at' => now()]);
        $draft = DB::table('ai_editorial_drafts')->insertGetId(['feature' => 'trend_draft', 'slot_key' => 'trend:delete-test', 'status' => 'approved', 'publication_at' => now()->addDay(), 'created_at' => now(), 'updated_at' => now()]);
        $active = DB::table('ai_editorial_drafts')->insertGetId(['feature' => 'trend_draft', 'slot_key' => 'trend:active-test', 'status' => 'research_queued', 'created_at' => now(), 'updated_at' => now()]);
        $base = '/pmwayadmin/ai/insights';
        $this->actingAs($member)->deleteJson($base.'/drafts/'.$draft)->assertForbidden();
        $this->actingAs($admin)->get($base.'?section=setup&tab=schedule')->assertRedirect();
        $this->get($base.'?section=reports&list=review&draft='.$draft)->assertOk()->assertInertia(fn (AssertableInertia $page) => $page->component('admin/CareerTrendReports')->where('reviewId', $draft));
        $this->deleteJson($base.'/drafts/'.$active)->assertConflict();
        $this->deleteJson($base.'/drafts/'.$draft)->assertOk()->assertJson(['status'=>'deleted']);
        $this->deleteJson($base.'/drafts/'.$draft)->assertOk();
        $this->assertDatabaseHas('ai_editorial_drafts', ['id'=>$draft, 'status'=>'deleted', 'slot_key'=>'trend:delete-test']);
        $this->assertDatabaseHas('ai_audit_events', ['action'=>'career_trends.draft.delete', 'subject_id'=>$draft]);
        $this->getJson($base.'/drafts?view=drafts')->assertOk()->assertJsonMissing(['id'=>$draft]);
    }

    public function test_unknown_provider_draft_can_be_deleted_without_settling_request(): void
    {
        $admin = User::factory()->create(['is_admin'=>true,'status'=>'active','email_verified_at'=>now()]);
        $draft = DB::table('ai_editorial_drafts')->insertGetId(['feature'=>'trend_draft','slot_key'=>'trend:unknown-delete','status'=>'queued','created_at'=>now(),'updated_at'=>now()]);
        $requestId = DB::table('ai_requests')->insertGetId([
            'request_uuid'=>(string) \Illuminate\Support\Str::uuid(),'feature_code'=>'trend_draft','subject_type'=>'editorial_draft','subject_id'=>$draft,
            'model'=>'gpt-test','status'=>'provider_status_unknown','error_code'=>'RECONCILING','estimated_hold'=>4,
            'payload_encrypted'=>\Illuminate\Support\Facades\Crypt::encryptString('{}'),'created_at'=>now(),'updated_at'=>now(),
        ]);
        DB::table('ai_editorial_drafts')->where('id',$draft)->update(['request_id'=>$requestId]);
        $base = '/pmwayadmin/ai/insights/drafts';
        $this->actingAs($admin)->getJson('/pmwayadmin/ai/editorial/'.$draft)->assertOk()->assertJsonPath('can_delete',true)->assertJsonPath('can_retry',false);
        $this->getJson($base.'?view=drafts')->assertOk()->assertJsonFragment(['id'=>$draft,'can_delete'=>true]);
        $this->deleteJson($base.'/'.$draft)->assertOk()->assertJson(['status'=>'deleted']);
        $this->assertDatabaseHas('ai_requests',['id'=>$requestId,'status'=>'provider_status_unknown','error_code'=>'RECONCILING','estimated_hold'=>4]);
        $this->assertDatabaseHas('ai_editorial_drafts',['id'=>$draft,'status'=>'deleted','request_id'=>$requestId]);
        $this->getJson($base.'?view=drafts')->assertOk()->assertJsonMissing(['id'=>$draft]);
        $this->getJson($base.'?view=history')->assertOk()->assertJsonFragment(['id'=>$requestId,'status'=>'provider_status_unknown']);
    }

    public function test_delete_report_unpublishes_and_retains_engagement_records(): void
    {
        $this->withoutVite();
        $admin = User::factory()->create(['is_admin'=>true, 'status'=>'active', 'email_verified_at'=>now()]);
        $member = User::factory()->create(['is_admin'=>false, 'status'=>'active', 'email_verified_at'=>now()]);
        $id = DB::table('trend_articles')->insertGetId(['slug'=>'delete-insight-test','title'=>'Test insight','summary'=>'Test summary','body_markdown'=>'Test body','category'=>'Project Management','status'=>'published','listed'=>true,'ai_generated'=>false,'approved_by'=>$admin->id,'published_at'=>now()->subMinute(),'created_at'=>now(),'updated_at'=>now()]);
        DB::table('trend_bookmarks')->insert(['article_id'=>$id,'user_id'=>$member->id,'created_at'=>now(),'updated_at'=>now()]);
        $this->actingAs($member)->delete('/pmwayadmin/insight-reports/'.$id)->assertForbidden();
        $this->actingAs($admin)->from('/pmwayadmin/insight-reports')->delete('/pmwayadmin/insight-reports/'.$id)->assertRedirect('/pmwayadmin/insight-reports');
        $this->assertDatabaseHas('trend_articles',['id'=>$id,'status'=>'deleted','listed'=>false]);
        $this->assertDatabaseHas('trend_bookmarks',['article_id'=>$id,'user_id'=>$member->id]);
        $this->get('/pmwayadmin/insight-reports/'.$id.'/edit')->assertNotFound();
        $this->get('/pmwayadmin/insight-reports')->assertOk()->assertInertia(fn (AssertableInertia $page) => $page->component('admin/TrendReports')->where('reports.total', DB::table('trend_articles')->where('status','!=','deleted')->count()));
    }

    public function test_admin_save_preserves_reader_document_and_public_page_receives_reader_settings(): void
    {
        $this->withoutVite();
        $admin = User::factory()->create(['is_admin'=>true, 'status'=>'active', 'email_verified_at'=>now()]);
        $paragraph = trim(str_repeat('Project delivery teams use verified findings to coordinate schedules across portfolios. ', 25));
        $body = $paragraph."\n\n[rich:stats]\n\n[S1](<https://example.org/report>)";
        $readerDocument = [
            'schemaVersion' => 1,
            'blocks' => [
                ['type' => 'paragraph', 'text' => $paragraph, 'sourceIds' => ['S1']],
                ['type' => 'stats', 'items' => [['87%', 'Adoption']], 'sourceIds' => ['S1']],
            ],
            'sources' => [['id' => 'S1', 'publisher' => 'Example', 'title' => 'Report', 'published_date' => '2026-12-01', 'url' => 'https://example.org/report']],
        ];
        $meta = [
            'readMinutes' => 2,
            'articleType' => 'Trend Analysis',
            'articleLength' => 'standard',
            'editorialTemplateVersion' => 2,
            'articleSources' => [['id' => 'S1', 'publisher' => 'Example', 'title' => 'Report', 'published_date' => '2026-12-01', 'url' => 'https://example.org/report']],
            'readerDocument' => $readerDocument,
        ];
        $sourceId = DB::table('trend_sources')->insertGetId([
            'publisher' => 'Example',
            'canonical_url' => 'https://example.org/report',
            'content_hash' => hash('sha256', 'https://example.org/report'),
            'rights_status' => 'verified',
            'excerpt_encrypted' => \Illuminate\Support\Facades\Crypt::encryptString('Verified excerpt'),
            'verified_by' => $admin->id,
            'created_at' => now(),
            'updated_at' => now(),
        ]);
        $articleId = DB::table('trend_articles')->insertGetId([
            'slug' => 'preserve-reader-doc-test',
            'title' => 'Project delivery teams adopt structured evidence for quarterly planning',
            'summary' => 'Recent evidence shows project delivery teams adopt structured planning methods across global portfolios to keep complex schedules predictable, mitigate operational risks, and stay closely aligned with long-term strategic organizational goals.',
            'category' => 'Career Trends',
            'status' => 'draft',
            'listed' => true,
            'ai_generated' => true,
            'approved_by' => $admin->id,
            'revision' => 0,
            'body_markdown' => $body,
            'presentation' => json_encode($meta, JSON_THROW_ON_ERROR),
            'sections' => '[]',
            'created_at' => now(),
            'updated_at' => now(),
        ]);
        DB::table('trend_article_sources')->insert(['article_id' => $articleId, 'source_id' => $sourceId]);
        DB::table('career_trend_settings')->updateOrInsert(['id' => 1], [
            'settings' => json_encode([
                'insights_state' => [
                    'writing.typography' => 'Serif editorial',
                    'writing.fontSize' => 19,
                    'writing.inlineCitations' => 'Clickable publisher attribution',
                    'writing.sourceList' => 'Ordered by publication date',
                ],
            ], JSON_THROW_ON_ERROR),
            'updated_at' => now(),
        ]);

        $this->actingAs($admin)->put('/pmwayadmin/insight-reports/'.$articleId, [
            'revision' => 0,
            'slug' => 'preserve-reader-doc-test',
            'title' => 'Project delivery teams adopt structured evidence for quarterly planning',
            'summary' => 'Recent evidence shows project delivery teams adopt structured planning methods across global portfolios to keep complex schedules predictable, mitigate operational risks, and stay closely aligned with long-term strategic organizational goals.',
            'category' => 'Career Trends',
            'status' => 'published',
            'listed' => true,
            'body_markdown' => $body,
            'presentation' => ['readMinutes' => 2, 'sources' => []],
            'sections' => [],
        ])->assertRedirect()->assertSessionHasNoErrors();

        $savedPresentation = json_decode((string) DB::table('trend_articles')->where('id', $articleId)->value('presentation'), true);
        $this->assertSame($readerDocument, $savedPresentation['readerDocument'] ?? null);

        $this->get('/insights/preserve-reader-doc-test')->assertOk()->assertInertia(fn (AssertableInertia $page) => $page
            ->component('trends/Show')
            ->where('readerSettings.typography', 'Serif editorial')
            ->where('readerSettings.fontSize', 19)
            ->where('readerSettings.inlineCitations', 'Clickable publisher attribution')
            ->where('readerSettings.sourceList', 'Ordered by publication date')
            ->where('article.readerDocument.blocks.1.type', 'stats')
        );
    }
}
