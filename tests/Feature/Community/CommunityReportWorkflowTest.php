<?php

namespace Tests\Feature\Community;

use App\Models\Comment;
use App\Models\Post;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Queue;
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
        $this->patchJson("/admin/post-reports/{$commentReport}", ['decision' => 'keep', 'decision_reason' => 'No policy violation.'])->assertForbidden();
        $this->actingAs($admin)->patchJson("/admin/post-reports/{$commentReport}", ['decision' => 'keep'])->assertUnprocessable();
        $this->patch("/admin/post-reports/{$commentReport}", ['decision' => 'keep', 'decision_reason' => 'No policy violation.'])->assertRedirect();
        $this->patch("/admin/post-reports/{$postReport}", ['decision' => 'delete', 'decision_reason' => 'Unrelated promotional link.'])->assertRedirect();
        $this->patch("/admin/post-reports/{$postReport}", ['decision' => 'delete', 'decision_reason' => 'Duplicate action.'])->assertRedirect();
        $this->assertSoftDeleted('posts', ['id' => $post->id]);
        $this->assertDatabaseCount('activity_audit_events', 1);
        $this->assertDatabaseHas('activity_audit_events', ['actor_id' => $admin->id, 'member_id' => $author->id, 'event' => 'post_deleted', 'subject_id' => $post->id]);
        $this->assertDatabaseHas('post_reports', ['id' => $commentReport, 'status' => 'kept', 'decision_reason' => 'No policy violation.']);
        $this->assertDatabaseHas('post_reports', ['id' => $postReport, 'status' => 'deleted']);
        $this->assertDatabaseCount('notifications', 2);
        $this->actingAs($other)->getJson('/notifications/feed')->assertOk()->assertJsonCount(0, 'items');
        $this->actingAs($reporter)->getJson('/notifications/feed')->assertOk()->assertJsonCount(2, 'items');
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
