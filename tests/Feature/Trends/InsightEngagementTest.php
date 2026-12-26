<?php

namespace Tests\Feature\Trends;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Tests\TestCase;

final class InsightEngagementTest extends TestCase
{
    use RefreshDatabase;

    public function test_member_engagement_is_persistent_and_idempotent(): void
    {
        $this->withoutVite();
        $member = User::factory()->create(['onboarding_step'=>3,'status'=>'active']);
        $other = User::factory()->create(['onboarding_step'=>3,'status'=>'active']);
        $id = DB::table('trend_articles')->insertGetId(['slug'=>'engagement-test','title'=>'Test insight','summary'=>'Test summary','body_markdown'=>'Test content','category'=>'Project Management','status'=>'published','listed'=>true,'ai_generated'=>true,'published_at'=>now()->subMinute(),'created_at'=>now(),'updated_at'=>now()]);
        $path = '/insights/engagement-test';
        $this->postJson($path.'/reaction',['type'=>'like'])->assertUnauthorized();
        $this->actingAs($member)->postJson($path.'/reaction',['type'=>'like'])->assertOk()->assertJson(['reaction'=>'like','count'=>1]);
        $this->postJson($path.'/reaction',['type'=>'love'])->assertOk()->assertJson(['reaction'=>'love','count'=>1]);
        $this->postJson($path.'/bookmark')->assertOk()->assertJson(['saved'=>true]);
        $this->postJson($path.'/bookmark')->assertOk();
        $key = (string) Str::uuid();
        $this->postJson($path.'/comments',['body'=>'Test comment','request_key'=>$key])->assertOk();
        $this->postJson($path.'/comments',['body'=>'Test comment','request_key'=>$key])->assertOk();
        $this->assertDatabaseCount('trend_comments',1);
        $comment = DB::table('trend_comments')->where('article_id',$id)->value('id');
        $this->actingAs($other)->postJson($path.'/comments',['body'=>'Test reply','request_key'=>(string)Str::uuid(),'parent_id'=>$comment])->assertOk();
        $this->postJson($path.'/comments/'.$comment.'/like')->assertOk()->assertJson(['liked'=>true,'count'=>1]);
        $this->postJson($path.'/comments/'.$comment.'/reactions',['type'=>'love'])->assertOk()->assertJson(['reaction'=>'love','count'=>1]);
        $this->assertDatabaseHas('trend_comment_likes',['comment_id'=>$comment,'user_id'=>$other->id,'type'=>'love']);
        $this->getJson($path.'/comments')->assertOk()->assertJsonPath('data.0.viewer_reaction','love');
        $this->deleteJson($path.'/comments/'.$comment.'/reactions')->assertOk()->assertJson(['reaction'=>null,'count'=>0]);
        $this->postJson($path.'/comments/'.$comment.'/reactions',['type'=>'invalid'])->assertUnprocessable();
        $this->postJson($path.'/comments/'.$comment.'/report',['reason'=>'Test report'])->assertOk();
        $this->actingAs($member)->postJson('/insights/subscription',['email'=>$member->email])->assertOk()->assertJson(['subscribed'=>true]);
        $this->assertDatabaseHas('trend_subscribers',['user_id'=>$member->id]);
        $this->get('/pmwayadmin/insight-reports/subscribers')->assertStatus(403);
        $admin = User::factory()->create(['is_admin'=>true,'status'=>'active','email_verified_at'=>now()]);
        $this->actingAs($admin)->get('/pmwayadmin/insight-reports/subscribers')->assertOk()->assertInertia(fn (\Inertia\Testing\AssertableInertia $page) => $page->component('admin/InsightSubscribers')->where('subscribers.data.0.user_id',$member->id));
        $this->actingAs($member);
        $this->deleteJson('/insights/subscription')->assertOk()->assertJson(['subscribed'=>false]);
        $this->deleteJson($path.'/bookmark')->assertOk()->assertJson(['saved'=>false]);
        $this->assertDatabaseHas('trend_reactions',['article_id'=>$id,'user_id'=>$member->id,'type'=>'love']);
        $this->assertDatabaseMissing('trend_bookmarks',['article_id'=>$id,'user_id'=>$member->id]);
    }
}
