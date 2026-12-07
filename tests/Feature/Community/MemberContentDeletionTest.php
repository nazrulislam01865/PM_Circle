<?php

namespace Tests\Feature\Community;

use App\Models\Comment;
use App\Models\Post;
use App\Models\Scenario;
use App\Models\ScenarioResponse;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Inertia\Testing\AssertableInertia as Assert;
use Tests\TestCase;

final class MemberContentDeletionTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->withoutVite();
        config(['pm-ai.post_check_enabled' => false, 'community.engagement_write_gate' => false,
            'community.engagement_stats_writes' => true, 'community.engagement_stats_reads' => true,
            'community.engagement_comment_reads' => true]);
    }

    private function member(): User
    {
        return User::factory()->create(['onboarding_step' => 3, 'status' => 'active']);
    }

    private function createPost(User $owner): Post
    {
        return Post::create(['author_id' => $owner->id, 'body' => 'Project discussion', 'status' => 'published',
            'visibility' => 'public', 'published_at' => now()]);
    }

    public function test_post_confirmation_and_ownership_are_required_and_discussion_is_retained_for_audit(): void
    {
        $owner = $this->member();
        $other = $this->member();
        $post = $this->createPost($owner);
        $reply = $post->comments()->create(['author_id' => $other->id, 'body' => 'Keep original discussion']);
        $url = '/posts/'.$post->id;
        $this->actingAs($other)->deleteJson($url, ['confirmation' => 'DELETE'])->assertForbidden();
        $this->actingAs($owner)->deleteJson($url)->assertUnprocessable();
        foreach (['deleted', 'DE LETE', ''] as $invalid) {
            $this->deleteJson($url, ['confirmation' => $invalid])->assertUnprocessable();
        }
        $this->deleteJson($url, ['confirmation' => ' DeLeTe '])->assertOk();
        $this->assertSoftDeleted($post);
        $this->assertDatabaseHas('comments', ['id' => $reply->id, 'body' => 'Keep original discussion']);
        $this->getJson($url.'/comments/preview')->assertNotFound();
        $this->assertDatabaseHas('activity_audit_events', ['actor_id' => $owner->id, 'event' => 'post_deleted', 'subject_id' => $post->id]);
    }

    public function test_owner_root_deletion_preserves_approved_replies_and_redacts_original_content(): void
    {
        $owner = $this->member();
        $other = $this->member();
        $post = $this->createPost($owner);
        $root = $post->comments()->create(['author_id' => $owner->id, 'body' => 'Original private audit text']);
        $reply = $post->comments()->create(['author_id' => $other->id, 'parent_id' => $root->id, 'body' => 'Surviving reply']);
        $url = '/posts/'.$post->id.'/comments/'.$root->id;
        $this->actingAs($other)->deleteJson($url)->assertForbidden();
        $this->actingAs($owner)->deleteJson($url)->assertOk()->assertJsonPath('thread_retained', true)
            ->assertJsonPath('post_comments_count', 1)->assertJsonPath('root_replies_count', 1);
        $this->assertSoftDeleted($root);
        $this->assertDatabaseHas('comments', ['id' => $root->id, 'body' => 'Original private audit text']);
        $this->actingAs($other)->getJson('/posts/'.$post->id.'/comments/preview')->assertOk()
            ->assertJsonPath('data.0.body', 'Comment deleted')->assertJsonPath('data.0.viewer_is_author', false)
            ->assertJsonPath('data.0.replies.0.body', 'Surviving reply')->assertDontSee('Original private audit text');
        $this->getJson($url.'/replies')->assertOk()->assertJsonPath('data.0.id', $reply->id);
        $this->get('/posts/'.$post->id)->assertOk()->assertInertia(fn (Assert $page) => $page
            ->where('comments.data.0.body', 'Comment deleted')->where('comments.data.0.replies.0.id', $reply->id));
        $this->artisan('community:backfill-engagement-stats', ['--verify' => true])->assertExitCode(0);
        $this->deleteJson('/posts/'.$post->id.'/comments/'.$reply->id)->assertOk()->assertJsonPath('post_comments_count', 0);
        $this->getJson('/posts/'.$post->id.'/comments/preview')->assertOk()->assertJsonCount(0, 'data');
        $this->artisan('community:backfill-engagement-stats', ['--verify' => true])->assertExitCode(0);
        $this->assertDatabaseHas('activity_audit_events', ['event' => 'comment_deleted', 'subject_id' => $root->id]);
    }

    public function test_challenge_answer_deletion_hides_feedback_and_allows_a_new_answer_only_while_open(): void
    {
        $owner = $this->member();
        $other = $this->member();
        $scenario = Scenario::create(['slug' => 'deletion-test', 'title' => 'Challenge', 'summary' => 'Summary',
            'situation' => 'A project is delayed.', 'known_facts' => [], 'topics' => [], 'focus' => 'Risk',
            'status' => 'published', 'published_at' => now()->subMinute(), 'expires_at' => now()->addHour()]);
        $answer = $scenario->responses()->create(['user_id' => $owner->id, 'body' => 'Old answer', 'ai_feedback' => ['gaps' => ['Feedback']], 'ai_review_status' => 'completed']);
        $reply = $scenario->responses()->create(['user_id' => $other->id, 'body' => 'Old reply', 'parent_id' => $answer->id]);
        $url = '/scenarios/'.$scenario->id.'/responses/'.$answer->id;
        $this->actingAs($other)->deleteJson($url, ['confirmation' => 'DELETE'])->assertForbidden();
        $this->actingAs($owner)->deleteJson($url, ['confirmation' => 'DE LETE'])->assertUnprocessable();
        $this->deleteJson($url, ['confirmation' => ' DeLeTe '])->assertOk();
        $this->assertSoftDeleted($answer);
        $this->assertDatabaseHas('scenario_responses', ['id' => $reply->id, 'body' => 'Old reply']);
        $this->assertDatabaseHas('activity_audit_events', ['event' => 'challenge_answer_deleted', 'subject_id' => $answer->id, 'actor_id' => $owner->id]);
        $this->get('/scenarios/'.$scenario->slug)->assertOk()->assertInertia(fn (Assert $page) => $page->has('responses.data', 0));
        $this->post('/scenarios/'.$scenario->id.'/responses', ['body' => 'New answer'])->assertRedirect();
        $this->assertDatabaseHas('scenario_responses', ['scenario_id' => $scenario->id, 'body' => 'New answer', 'deleted_at' => null]);
        $this->postJson('/scenarios/'.$scenario->id.'/responses', ['body' => 'Cannot reply', 'parent_id' => $answer->id])->assertUnprocessable();
        $scenario->update(['expires_at' => now()->subMinute()]);
        $this->post('/scenarios/'.$scenario->id.'/responses', ['body' => 'Late answer'])->assertSessionHasErrors('body');
        $this->assertDatabaseMissing('scenario_responses', ['body' => 'Late answer']);
    }
}
