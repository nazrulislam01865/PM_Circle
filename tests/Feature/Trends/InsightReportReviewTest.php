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
        $base = '/admin/ai/insights';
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
        $base = '/admin/ai/insights/drafts';
        $this->actingAs($admin)->getJson('/admin/ai/editorial/'.$draft)->assertOk()->assertJsonPath('can_delete',true)->assertJsonPath('can_retry',false);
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
        $this->actingAs($member)->delete('/admin/insight-reports/'.$id)->assertForbidden();
        $this->actingAs($admin)->from('/admin/insight-reports')->delete('/admin/insight-reports/'.$id)->assertRedirect('/admin/insight-reports');
        $this->assertDatabaseHas('trend_articles',['id'=>$id,'status'=>'deleted','listed'=>false]);
        $this->assertDatabaseHas('trend_bookmarks',['article_id'=>$id,'user_id'=>$member->id]);
        $this->get('/admin/insight-reports/'.$id.'/edit')->assertNotFound();
        $this->get('/admin/insight-reports')->assertOk()->assertInertia(fn (AssertableInertia $page) => $page->component('admin/TrendReports')->where('reports.total', DB::table('trend_articles')->where('status','!=','deleted')->count()));
    }
}
