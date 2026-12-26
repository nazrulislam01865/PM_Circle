<?php

namespace Tests\Feature\Community;

use App\Models\Comment;
use App\Models\Post;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Queue;
use Illuminate\Support\Facades\Storage;
use Inertia\Testing\AssertableInertia as Assert;
use Tests\TestCase;

final class CommunityReportWorkflowTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->withoutVite();
        Queue::fake();
        config(['community.engagement_stats_reads' => false, 'community.engagement_stats_writes' => false,
            'community.engagement_write_gate' => false]);
    }

    public function test_reports_are_owner_checked_deduplicated_resolved_and_notified(): void
    {
        $author = User::factory()->create(['onboarding_step' => 3]);
        $reporter = User::factory()->create(['onboarding_step' => 3]);
        $other = User::factory()->create(['onboarding_step' => 3]);
        $admin = User::factory()->create(['onboarding_step' => 3, 'is_admin' => true, 'status' => 'active']);
        $post = Post::create(['author_id' => $author->id, 'body' => 'Community post', 'status' => 'published', 'visibility' => 'public', 'published_at' => now()]);
        $comment = Comment::create(['post_id' => $post->id, 'author_id' => $author->id, 'body' => 'Community comment']);
        $commentUrl = "/posts/{$post->id}/comments/{$comment->id}";
        $report = ['reason' => 'spam'];
        $this->actingAs($author)->postJson($commentUrl.'/report', $report)->assertForbidden();
        $this->actingAs($reporter)->deleteJson($commentUrl)->assertForbidden();
        $this->postJson($commentUrl.'/report', $report)->assertCreated();
        $this->postJson($commentUrl.'/report', $report)->assertCreated();
        $this->postJson("/posts/{$post->id}/report", $report)->assertCreated();
        $this->assertDatabaseCount('post_reports', 2);
        $commentReport = DB::table('post_reports')->where('comment_id', $comment->id)->value('id');
        $postReport = DB::table('post_reports')->whereNull('comment_id')->value('id');
        $this->patchJson("/pmwayadmin/post-reports/{$commentReport}", ['decision' => 'keep', 'decision_reason' => 'No policy violation.'])->assertForbidden();
        $this->actingAs($admin)->patchJson("/pmwayadmin/post-reports/{$commentReport}", ['decision' => 'keep'])->assertUnprocessable();
        $this->patch("/pmwayadmin/post-reports/{$commentReport}", ['decision' => 'keep', 'decision_reason' => 'No policy violation.'])->assertRedirect();
        $this->patch("/pmwayadmin/post-reports/{$postReport}", ['decision' => 'delete', 'decision_reason' => 'Unrelated promotional link.'])->assertRedirect();
        $this->patch("/pmwayadmin/post-reports/{$postReport}", ['decision' => 'delete', 'decision_reason' => 'Duplicate action.'])->assertRedirect();
        $this->assertSoftDeleted('posts', ['id' => $post->id]);
        $this->assertDatabaseCount('activity_audit_events', 1);
        $this->assertDatabaseHas('activity_audit_events', ['actor_id' => $admin->id, 'member_id' => $author->id, 'event' => 'post_deleted', 'subject_id' => $post->id]);
        $this->assertDatabaseHas('post_reports', ['id' => $commentReport, 'status' => 'kept', 'decision_reason' => 'No policy violation.']);
        $this->assertDatabaseHas('post_reports', ['id' => $postReport, 'status' => 'deleted']);
        // Reporter decisions only; moderators also receive a new-report alert.
        $this->assertSame(2, \Illuminate\Support\Facades\DB::table('notifications')->where('type', '!=', 'report_received')->count());
        $this->actingAs($other)->getJson('/notifications/feed')->assertOk()->assertJsonCount(0, 'items');
        $this->actingAs($reporter)->getJson('/notifications/feed')->assertOk()->assertJsonCount(2, 'items');
    }

    public function test_post_is_hidden_only_from_reporter_until_approved_and_manual_hides_are_preserved(): void
    {
        $author = User::factory()->create(['onboarding_step' => 3]);
        $reporter = User::factory()->create(['onboarding_step' => 3]);
        $other = User::factory()->create(['onboarding_step' => 3]);
        $admin = User::factory()->create(['onboarding_step' => 3, 'is_admin' => true, 'status' => 'active']);
        $post = Post::create(['author_id' => $author->id, 'body' => 'Report review test', 'status' => 'published',
            'visibility' => 'public', 'published_at' => now(), 'image_path' => '/post-media/review.png']);
        $publishedAt = $post->published_at->toDateTimeString();
        Storage::fake('public');
        Storage::disk('public')->put('post-images/review.png', 'image bytes');
        $url = "/posts/{$post->id}";
        $this->actingAs($reporter)->postJson($url.'/report', ['reason' => 'other'])->assertUnprocessable();
        $this->get('/post-media/review.png')->assertOk();
        $this->postJson($url.'/report', ['reason' => 'other', 'details' => 'Potential policy violation.'])
            ->assertCreated()->assertJsonPath('hidden', true);
        $this->postJson($url.'/report', ['reason' => 'spam'])->assertCreated();
        $this->assertDatabaseCount('post_reports', 1);
        $this->assertDatabaseMissing('post_hides', ['post_id' => $post->id, 'user_id' => $reporter->id]);
        $this->assertSame('published', $post->fresh()->status);
        $this->get($url)->assertNotFound();
        $this->get('/post-media/review.png')->assertNotFound();
        $this->assertFalse(Post::query()->forFeed('all', $reporter->id)->whereKey($post->id)->exists());
        $this->actingAs($other)->get($url)->assertOk();
        $this->get('/post-media/review.png')->assertOk();
        $this->assertTrue(Post::query()->forFeed('all', $other->id)->whereKey($post->id)->exists());
        $this->actingAs($author)->get($url)->assertOk();
        $this->actingAs($author)->patchJson($url, ['body' => 'Changed after reporting'])->assertForbidden();
        $this->actingAs($other)->deleteJson($url.'/hide')->assertOk();
        $this->postJson($url.'/report', ['reason' => 'spam'])->assertCreated();
        DB::table('post_hides')->insert(['post_id' => $post->id, 'user_id' => $other->id, 'created_at' => now()]);
        $reportId = DB::table('post_reports')->where('reporter_id', $reporter->id)->value('id');
        $this->actingAs($admin)->get('/pmwayadmin/post-reports')->assertOk()->assertInertia(fn (Assert $page) => $page
            ->component('admin/PostModeration')->has('reports.data', 2));
        $this->get("/pmwayadmin/post-reports/{$reportId}/media")->assertOk();
        $this->patch("/pmwayadmin/post-reports/{$reportId}", ['decision' => 'approve', 'decision_reason' => 'Complies with community standards.'])->assertRedirect();
        $this->assertSame('published', $post->fresh()->status);
        $this->assertSame($publishedAt, $post->fresh()->published_at->toDateTimeString());
        $this->assertSame(2, DB::table('post_reports')->where('status', 'kept')->count());
        $this->assertTrue(Post::query()->forFeed('all', $reporter->id)->whereKey($post->id)->exists());
        $this->assertFalse(Post::query()->forFeed('all', $other->id)->whereKey($post->id)->exists());
        $this->actingAs($reporter)->get($url)->assertOk();
        $this->get('/post-media/review.png')->assertOk();
        $this->postJson($url.'/report', ['reason' => 'spam'])->assertStatus(409);
        $this->assertSame('published', $post->fresh()->status);
    }

    public function test_comment_thread_is_hidden_only_from_reporter_and_global_engagement_counts_are_preserved(): void
    {
        config(['community.engagement_stats_writes' => true, 'community.engagement_stats_reads' => true,
            'community.engagement_comment_reads' => true]);
        $author = User::factory()->create(['onboarding_step' => 3]);
        $reporter = User::factory()->create(['onboarding_step' => 3]);
        $other = User::factory()->create(['onboarding_step' => 3]);
        $admin = User::factory()->create(['onboarding_step' => 3, 'is_admin' => true, 'status' => 'active']);
        $post = Post::create(['author_id' => $author->id, 'body' => 'Discussion', 'status' => 'published', 'visibility' => 'public', 'published_at' => now()]);
        $root = Comment::create(['post_id' => $post->id, 'author_id' => $author->id, 'body' => 'Root comment']);
        $reply = Comment::create(['post_id' => $post->id, 'author_id' => $other->id, 'parent_id' => $root->id, 'body' => 'Reply comment']);
        $url = "/posts/{$post->id}/comments/{$root->id}";
        $this->actingAs($reporter)->postJson($url.'/report', ['reason' => 'harassment', 'details' => 'Review this thread.'])
            ->assertCreated()->assertJsonPath('post_comments_count', 2)->assertJsonPath('hidden', true);
        $this->assertTrue($root->fresh()->isVisible());
        $this->assertTrue($reply->fresh()->isVisible());
        $this->assertDatabaseHas('post_engagement_stats', ['post_id' => $post->id, 'comments_count' => 2]);
        $this->getJson("/posts/{$post->id}/comments/preview")->assertOk()->assertJsonCount(0, 'data');
        $this->assertFalse(Comment::query()->whereKey($reply->id)->notReportedBy($reporter->id)->exists());
        $this->actingAs($other)->getJson("/posts/{$post->id}/comments/preview")->assertOk()->assertJsonCount(1, 'data')->assertJsonCount(1, 'data.0.replies');
        $reportId = DB::table('post_reports')->where('comment_id', $root->id)->value('id');
        $this->actingAs($admin)->patch("/pmwayadmin/post-reports/{$reportId}", ['decision' => 'approve', 'decision_reason' => 'No violation found.'])->assertRedirect();
        $this->assertTrue($root->fresh()->isVisible());
        $this->assertTrue($reply->fresh()->isVisible());
        $this->assertDatabaseHas('post_engagement_stats', ['post_id' => $post->id, 'comments_count' => 2]);
        $this->actingAs($reporter)->postJson("/posts/{$post->id}/comments/{$reply->id}/report", ['reason' => 'spam'])->assertCreated()->assertJsonPath('post_comments_count', 2);
        $this->getJson("/posts/{$post->id}/comments/preview")->assertOk()->assertJsonCount(1, 'data')->assertJsonCount(0, 'data.0.replies');
        $this->actingAs($other)->getJson("/posts/{$post->id}/comments/preview")->assertOk()->assertJsonCount(1, 'data.0.replies');
        $reportId = DB::table('post_reports')->where('comment_id', $reply->id)->value('id');
        $this->actingAs($admin)->patch("/pmwayadmin/post-reports/{$reportId}", ['decision' => 'reject', 'decision_reason' => 'Spam confirmed.'])->assertRedirect();
        $this->assertSoftDeleted('comments', ['id' => $reply->id]);
        $this->assertTrue($root->fresh()->isVisible());
        $this->assertDatabaseHas('post_engagement_stats', ['post_id' => $post->id, 'comments_count' => 1]);
    }

    public function test_pending_report_survives_reporter_account_deletion(): void
    {
        $author = User::factory()->create(['onboarding_step' => 3]);
        $reporter = User::factory()->create(['onboarding_step' => 3]);
        $admin = User::factory()->create(['onboarding_step' => 3, 'is_admin' => true, 'status' => 'active']);
        $post = Post::create(['author_id' => $author->id, 'body' => 'Review after account closure', 'status' => 'published', 'visibility' => 'public', 'published_at' => now()]);
        $this->actingAs($reporter)->postJson("/posts/{$post->id}/report", ['reason' => 'spam'])->assertCreated();
        $reportId = DB::table('post_reports')->where('post_id', $post->id)->value('id');
        $this->actingAs($admin);
        $reporter->delete();
        $this->assertDatabaseHas('post_reports', ['id' => $reportId, 'reporter_id' => null, 'status' => 'pending']);
        $this->get('/pmwayadmin/post-reports')->assertOk()->assertInertia(fn (Assert $page) => $page
            ->component('admin/PostModeration')->has('reports.data', 1));
        $this->patch("/pmwayadmin/post-reports/{$reportId}", ['decision' => 'approve', 'decision_reason' => 'No violation found.'])->assertRedirect();
        $this->assertSame('published', $post->fresh()->status);
    }

    public function test_approved_reports_archive_content_for_everyone_and_archive_is_paginated_and_deduplicated(): void
    {
        $author = User::factory()->create(['onboarding_step' => 3]);
        $reporter = User::factory()->create(['onboarding_step' => 3]);
        $other = User::factory()->create(['onboarding_step' => 3]);
        $admin = User::factory()->create(['onboarding_step' => 3, 'is_admin' => true, 'status' => 'active']);
        $post = Post::create(['author_id' => $author->id, 'body' => 'Archived post', 'status' => 'published', 'visibility' => 'public', 'published_at' => now(), 'image_path' => '/post-media/archive.png']);
        $discussion = Post::create(['author_id' => $author->id, 'body' => 'Visible discussion', 'status' => 'published', 'visibility' => 'public', 'published_at' => now()]);
        $comment = Comment::create(['post_id' => $discussion->id, 'author_id' => $author->id, 'body' => 'Archived comment']);
        Storage::fake('public');
        Storage::disk('public')->put('post-images/archive.png', 'image bytes');
        $this->actingAs($reporter)->postJson("/posts/{$post->id}/report", ['reason' => 'spam'])->assertCreated();
        $this->actingAs($other)->postJson("/posts/{$post->id}/report", ['reason' => 'spam'])->assertCreated();
        $this->actingAs($reporter)->postJson("/posts/{$discussion->id}/comments/{$comment->id}/report", ['reason' => 'spam'])->assertCreated();
        $postReport = DB::table('post_reports')->where('post_id', $post->id)->min('id');
        $commentReport = DB::table('post_reports')->where('comment_id', $comment->id)->value('id');
        $this->get('/pmwayadmin/post-reports?tab=archived')->assertForbidden();
        $this->actingAs($admin)->patch("/pmwayadmin/post-reports/{$postReport}", ['decision' => 'approve_report', 'decision_reason' => 'Confirmed spam.'])->assertRedirect();
        $this->patch("/pmwayadmin/post-reports/{$commentReport}", ['decision' => 'approve_report', 'decision_reason' => 'Confirmed spam.'])->assertRedirect();
        $this->assertSoftDeleted('posts', ['id' => $post->id]);
        $this->assertSoftDeleted('comments', ['id' => $comment->id]);
        $this->assertSame(3, DB::table('post_reports')->where('status', 'deleted')->count());
        $this->get('/pmwayadmin/post-reports?tab=archived&per_page=10')->assertOk()->assertInertia(fn (Assert $page) => $page
            ->component('admin/PostModeration')->where('reports.total', 2)->has('reports.data', 2)->where('reports.per_page', 10));
        $this->get('/pmwayadmin/post-reports?tab=archived&kind=comment')->assertOk()->assertInertia(fn (Assert $page) => $page
            ->where('reports.total', 1)->where('reports.data.0.comment_id', $comment->id));
        $this->get("/pmwayadmin/post-reports/{$postReport}/media")->assertOk();
        $this->actingAs($other)->get("/posts/{$post->id}")->assertNotFound();
        $this->get('/post-media/archive.png')->assertNotFound();
        $this->getJson("/posts/{$discussion->id}/comments/preview")->assertOk()->assertJsonCount(0, 'data');
        $this->actingAs($author)->get("/posts/{$post->id}")->assertNotFound();
    }

    public function test_report_lists_are_server_paginated_filtered_and_dismissal_preserves_content(): void
    {
        $author = User::factory()->create(['onboarding_step' => 3]);
        $reporter = User::factory()->create(['onboarding_step' => 3]);
        $admin = User::factory()->create(['onboarding_step' => 3, 'is_admin' => true, 'status' => 'active']);
        $posts = [];
        for ($i = 0; $i < 11; $i++) {
            $post = Post::create(['author_id' => $author->id, 'body' => 'Report '.$i, 'status' => 'published', 'visibility' => 'public', 'published_at' => now()]);
            $posts[] = $post;
            DB::table('post_reports')->insert(['post_id' => $post->id, 'reporter_id' => $reporter->id, 'reason' => 'spam', 'status' => 'pending', 'created_at' => now(), 'updated_at' => now()]);
        }
        $this->actingAs($admin)->get('/pmwayadmin/post-reports?kind=post&per_page=10')->assertOk()->assertInertia(fn (Assert $page) => $page
            ->where('reports.total', 11)->where('reports.current_page', 1)->has('reports.data', 10)->where('pendingPosts', null));
        $this->get('/pmwayadmin/post-reports?kind=post&per_page=10&page=2')->assertOk()->assertInertia(fn (Assert $page) => $page
            ->where('reports.current_page', 2)->has('reports.data', 1));
        $this->get('/pmwayadmin/post-reports?kind=comment')->assertOk()->assertInertia(fn (Assert $page) => $page->where('reports.total', 0));
        $report = DB::table('post_reports')->where('post_id', $posts[0]->id)->value('id');
        $this->patch("/pmwayadmin/post-reports/{$report}", ['decision' => 'dismiss_report', 'decision_reason' => 'No violation.'])->assertRedirect();
        $this->assertDatabaseHas('post_reports', ['id' => $report, 'status' => 'kept']);
        $this->assertSame('published', $posts[0]->fresh()->status);
        $this->get('/pmwayadmin/post-reports?tab=archived')->assertOk()->assertInertia(fn (Assert $page) => $page->where('reports.total', 0));
        $this->actingAs($reporter)->get("/posts/{$posts[0]->id}")->assertOk();
    }

    public function test_every_work_queue_count_is_returned_on_every_tab_and_updates_after_decisions(): void
    {
        $author = User::factory()->create(['onboarding_step' => 3]);
        $admin = User::factory()->create(['onboarding_step' => 3, 'is_admin' => true, 'status' => 'active']);
        $published = Post::create(['author_id' => $author->id, 'body' => 'Reported post', 'status' => 'published', 'visibility' => 'public', 'published_at' => now()]);
        $waiting = Post::create(['author_id' => $author->id, 'body' => 'Waiting post', 'status' => 'pending_review', 'visibility' => 'public']);
        $comment = Comment::create(['post_id' => $published->id, 'author_id' => $author->id, 'body' => 'Waiting comment']);
        $comment->forceFill(['check_status' => 'pending_review'])->save();
        foreach (User::factory()->count(2)->create() as $reporter) {
            DB::table('post_reports')->insert(['post_id' => $published->id, 'reporter_id' => $reporter->id, 'reason' => 'spam', 'status' => 'pending', 'created_at' => now(), 'updated_at' => now()]);
        }

        $this->actingAs($admin);
        foreach (['pending', 'resolved', 'posts', 'comments', 'archived', 'members'] as $tab) {
            // List filters and page size must not narrow the attention counts.
            $this->get("/pmwayadmin/post-reports?tab={$tab}&kind=comment&per_page=10")->assertOk()->assertInertia(fn (Assert $page) => $page
                ->where('pendingCounts', ['pending' => 2, 'posts' => 1, 'comments' => 1]));
        }

        $reportId = DB::table('post_reports')->value('id');
        $this->patch("/pmwayadmin/post-reports/{$reportId}", ['decision' => 'dismiss_report', 'decision_reason' => 'No violation found.'])->assertRedirect();
        $this->post("/pmwayadmin/post-reviews/{$waiting->id}", ['decision' => 'approve'])->assertRedirect();
        $this->post("/pmwayadmin/comment-reviews/{$comment->id}", ['decision' => 'approve'])->assertRedirect();
        $this->get('/pmwayadmin/post-reports')->assertOk()->assertInertia(fn (Assert $page) => $page
            ->where('pendingCounts', ['pending' => 0, 'posts' => 0, 'comments' => 0]));
    }

    public function test_owner_can_delete_private_post_and_other_member_cannot_see_it(): void
    {
        $owner = User::factory()->create(['onboarding_step' => 3]);
        $other = User::factory()->create(['onboarding_step' => 3]);
        $post = Post::create(['author_id' => $owner->id, 'body' => 'Private failed check', 'status' => 'check_error', 'visibility' => 'public']);
        $this->actingAs($other)->getJson('/posts/check-feed')->assertOk()->assertJsonPath('private_count', 0);
        $this->deleteJson("/posts/{$post->id}")->assertForbidden();
        $this->actingAs($owner)->getJson('/posts/check-feed')->assertOk()->assertJsonPath('private_count', 1);
        $this->deleteJson("/posts/{$post->id}", ['confirmation' => 'DELETE'])->assertOk();
        $this->assertSoftDeleted('posts', ['id' => $post->id]);
    }
}
