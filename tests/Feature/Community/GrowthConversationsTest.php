<?php

namespace Tests\Feature\Community;

use App\Domain\Notifications\ActivityNotifier;
use App\Models\Post;
use App\Models\User;
use App\Support\Community\ReactionIconCatalog;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

final class GrowthConversationsTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->withoutVite();
        config(['community.engagement_stats_reads' => false, 'community.engagement_stats_writes' => false,
            'community.engagement_write_gate' => false, 'pm-ai.post_check_enabled' => false]);
    }

    public function test_real_publication_topic_filter_clap_bookmark_and_follow(): void
    {
        $this->assertNotContains('clap', ReactionIconCatalog::activeTypes());
        $this->assertContains('clap', ReactionIconCatalog::activeTypes(true));
        $author = User::factory()->create(['onboarding_step' => 3]);
        $reader = User::factory()->create(['onboarding_step' => 3]);
        $this->actingAs($author)->post('/posts', ['title' => 'Decision log', 'body' => 'Share a decision log.',
            'topic' => 'Question', 'growth_topic' => 'Leadership & People Management', 'return_to' => 'community'])->assertRedirect(route('community.index'));
        $post = Post::where('title', 'Decision log')->sole();
        $this->assertSame(['Leadership & People Management'], $post->tags);
        $this->patchJson('/posts/'.$post->id, ['title' => 'Decision journal', 'body' => 'Updated details.', 'topic' => 'Experience', 'growth_topic' => 'Agile & Scrum'])->assertOk()->assertJsonPath('topic', 'Experience');
        $this->assertSame(['Agile & Scrum'], $post->refresh()->tags);
        $this->patchJson('/posts/'.$post->id, ['title' => 'Decision log', 'body' => 'Share a decision log.', 'topic' => 'Question', 'growth_topic' => 'Leadership & People Management'])->assertOk();
        $this->getJson('/community/post-options')->assertOk()->assertJsonPath('topics.4', 'Leadership & People Management');
        $author->profile()->updateOrCreate([], ['visibility' => 'public']);
        $this->actingAs($reader)->postJson('/members/'.$author->id.'/follow')->assertOk()->assertJsonPath('following', true);
        $this->get('/community?tab=following&view=latest')->assertOk()->assertInertia(fn ($p) => $p->where('posts.data.0.id', $post->id));
        $this->deleteJson('/members/'.$author->id.'/follow')->assertOk()->assertJsonPath('following', false);
        $this->get('/community?tab=following&view=latest')->assertOk()->assertInertia(fn ($p) => $p->has('posts.data', 0));
        $this->actingAs($reader)->get('/community?topic=Question&tag=Leadership+%26+People+Management')->assertOk()->assertInertia(fn ($p) => $p
            ->component('community/Feed')->where('growthClapEnabled', true)->has('posts.data', 1)->where('posts.data.0.id', $post->id));
        $this->get('/community?tag=General+Discussion')->assertOk()->assertInertia(fn ($p) => $p->has('posts.data', 0));
        $this->postJson('/posts/'.$post->id.'/reactions', ['type' => 'clap'])->assertOk()->assertJsonPath('reaction', 'clap')->assertJsonPath('breakdown.clap', 1);
        $this->postJson('/posts/'.$post->id.'/save')->assertSuccessful();
        $this->get('/saved-posts')->assertOk()->assertInertia(fn ($p) => $p->component('community/SavedPosts')->where('posts.data.0.viewer_saved', true)->where('posts.data.0.viewer_reaction', 'clap'));
        $this->get('/posts/'.$post->id.'?sort=oldest')->assertOk()->assertInertia(fn ($p) => $p->where('viewerSaved', true)->where('commentSort', 'oldest'));
        $this->deleteJson('/posts/'.$post->id.'/save')->assertSuccessful();
        $this->get('/saved-posts')->assertOk()->assertInertia(fn ($p) => $p->has('posts.data', 0));
    }

    public function test_ranked_feed_cursor_respects_filters_and_continues_in_liked_order(): void
    {
        $author = User::factory()->create(['onboarding_step' => 3]);
        $reader = User::factory()->create(['onboarding_step' => 3]);
        for ($i = 0; $i < 24; $i++) {
            $p = Post::create(['author_id' => $author->id, 'title' => "Discussion $i", 'body' => 'Details', 'topic' => 'Discussion',
                'tags' => ['Agile & Scrum'], 'status' => 'published', 'visibility' => 'public', 'published_at' => now()->subDays(30 - $i)]);
            if ($i < 2) {
                DB::table('post_reactions')->insert(['post_id' => $p->id, 'user_id' => $reader->id, 'type' => 'like', 'created_at' => now(), 'updated_at' => now()]);
            }
            $ids[] = $p->id;
        }
        $this->get('/community?sort=liked&tag=Agile+%26+Scrum')->assertOk()->assertInertia(function ($p) use (&$cursor, $ids) {
            $p->where('posts.data.0.id', $ids[1])->where('posts.data.1.id', $ids[0])->has('posts.data', 20);
            $cursor = $p->toArray()['props']['posts']['next_cursor'];
        });
        $this->getJson('/community/feed-page?'.http_build_query(['sort' => 'liked', 'tag' => 'Agile & Scrum', 'cursor' => $cursor]))->assertOk()->assertJsonCount(4, 'data');
        $this->getJson('/community/feed-page?'.http_build_query(['sort' => 'liked', 'tag' => 'Leadership & People Management', 'cursor' => $cursor]))->assertUnprocessable();
    }

    public function test_owner_settings_highlights_and_comments_are_persistent_and_scoped(): void
    {
        $author = User::factory()->create(['onboarding_step' => 3]);
        $reader = User::factory()->create(['onboarding_step' => 3]);
        $p = $author->posts()->create(['title' => 'A question', 'body' => 'Please share an experience.', 'topic' => 'Question', 'status' => 'published', 'visibility' => 'public', 'published_at' => now()]);
        $base = '/posts/'.$p->id;
        $reply = $this->actingAs($reader)->postJson($base.'/comments', ['body' => 'Test a smaller batch.'])->assertCreated()->json('comment.id');
        $this->patchJson($base.'/comments/'.$reply, ['body' => 'Start with a single team.'])->assertOk();
        $this->patchJson($base.'/discussion-settings', ['closed' => true])->assertForbidden();
        $this->patchJson($base.'/comments/'.$reply.'/highlight', ['highlighted' => true])->assertForbidden();
        $this->postJson($base.'/comments/'.$reply.'/reactions', ['type' => 'clap'])->assertOk()->assertJsonPath('breakdown.clap', 1);
        $this->actingAs($author)->patchJson($base.'/comments/'.$reply.'/highlight', ['highlighted' => true])->assertOk();
        $this->patchJson($base.'/comments/'.$reply, ['body' => 'Not mine.'])->assertForbidden();
        $this->patchJson($base.'/discussion-settings', ['closed' => true])->assertOk();
        $this->actingAs($reader)->postJson($base.'/comments', ['body' => 'One more comment.'])->assertStatus(423);
        $this->postJson($base.'/comments', ['body' => 'Reply after close.', 'parent_id' => $reply])->assertStatus(423);
        $this->get($base)->assertOk()->assertInertia(fn ($page) => $page->where('comments.data.0.id', $reply)->where('comments.data.0.is_highlighted', true)->where('comments.data.0.growth_counts.clap', 1)->where('comments.data.0.body', 'Start with a single team.'));
        $this->actingAs($author)->patchJson($base.'/discussion-settings', ['closed' => false])->assertOk();
        $this->actingAs($reader)->postJson($base.'/comments', ['body' => 'A reopened conversation.'])->assertCreated();
    }

    public function test_anonymous_contribution_is_not_identifiable_in_public_reads_and_notifications(): void
    {
        $author = User::factory()->create(['onboarding_step' => 3]);
        $reader = User::factory()->create(['onboarding_step' => 3, 'name' => 'Private Contributor']);
        $post = $author->posts()->create(['title' => 'A question', 'body' => 'Please share an experience.', 'topic' => 'Question', 'status' => 'published', 'visibility' => 'public', 'published_at' => now()]);
        $base = '/posts/'.$post->id;
        $this->actingAs($reader)->postJson($base.'/comments', ['is_anonymous' => true, 'body' => 'A free account cannot use anonymous posting.'])->assertUnprocessable();
        $comment = $post->comments()->create(['author_id' => $reader->id, 'body' => 'A useful perspective.', 'is_anonymous' => true]);
        $child = $post->comments()->create(['author_id' => $reader->id, 'body' => 'One more thought.', 'is_anonymous' => true, 'parent_id' => $comment->id]);
        app(ActivityNotifier::class)->forComment($comment, $reader->name);
        $notification = DB::table('notifications')->where('event_key', 'comment:'.$comment->id)->value('data');
        $this->assertStringContainsString('An anonymous member', (string) $notification);
        $this->assertStringNotContainsString($reader->name, (string) $notification);
        $this->actingAs($author)->get($base)->assertOk()->assertInertia(fn ($page) => $page->where('comments.data.0.author.name', 'Anonymous member')->missing('comments.data.0.author.id')->missing('comments.data.0.author_id')->missing('comments.data.0.replies.0.author.id'));
        $this->getJson($base.'/comments/preview')->assertOk()->assertJsonMissingPath('data.0.author.id')->assertJsonPath('data.0.author.name', 'Anonymous member');
        $this->getJson($base.'/comments/'.$comment->id.'/replies')->assertOk()->assertJsonMissingPath('data.0.author.id')->assertJsonPath('data.0.author.name','Anonymous member');
    }
    public function test_anonymous_mentions_and_replies_mask_actor_without_affecting_normal_activity(): void
    {
        $owner = User::factory()->create(['onboarding_step' => 3]);
        $mentioned = User::factory()->create(['onboarding_step' => 3]);
        $actor = User::factory()->create(['onboarding_step' => 3, 'name' => 'Known Private Author']);
        $post = $owner->posts()->create(['title' => 'Question', 'body' => 'What works?', 'topic' => 'Question',
            'visibility' => 'public', 'status' => 'published', 'published_at' => now()]);
        $root = $post->comments()->create(['author_id' => $owner->id, 'body' => 'First reply.']);
        $private = $post->comments()->create(['author_id' => $actor->id, 'body' => 'Follow-up.',
            'parent_id' => $root->id, 'is_anonymous' => true, 'mentions' => [['id' => $mentioned->id]]]);
        $public = $post->comments()->create(['author_id' => $actor->id, 'body' => 'Public follow-up.',
            'parent_id' => $root->id]);
        $notifier = app(ActivityNotifier::class);
        $notifier->forComment($private, $actor->name);
        $notifier->forComment($public, $actor->name);

        $notices = DB::table('notifications')->where('event_key', 'comment:'.$private->id)
            ->get(['type', 'data', 'notifiable_id'])->keyBy('type');
        $this->assertCount(2, $notices);
        foreach (['mention' => $mentioned, 'reply' => $owner] as $type => $recipient) {
            $notice = $notices->get($type);
            $data = json_decode($notice->data, true, flags: JSON_THROW_ON_ERROR);
            $this->assertSame($recipient->id, (int) $notice->notifiable_id);
            $this->assertStringStartsWith('An anonymous member ', $data['message']);
            $this->assertStringNotContainsString($actor->name, $notice->data);
            $this->assertSame(['message', 'url'], array_keys($data));
            $this->assertStringEndsWith('#comment-'.$private->id, $data['url']);
        }
        $this->assertStringContainsString($actor->name, (string) DB::table('notifications')
            ->where('event_key', 'comment:'.$public->id)->value('data'));
    }

}
