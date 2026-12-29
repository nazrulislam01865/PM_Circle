<?php

namespace Tests\Feature\Community;

use App\Domain\Notifications\ActivityNotifier;
use App\Models\Comment;
use App\Models\Post;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Queue;
use Illuminate\Support\Str;
use Tests\TestCase;

final class CommentMentionNotificationTest extends TestCase
{
    use RefreshDatabase;

    private function member(string $name): User
    {
        $member = User::factory()->create(['name' => $name, 'onboarding_step' => 3]);
        $member->profile()->create(['visibility' => 'public']);
        return $member;
    }

    private function follow(User $actor, User $target): void
    {
        DB::table('member_follows')->insert(['follower_id' => $actor->id, 'followed_id' => $target->id, 'created_at' => now(), 'updated_at' => now()]);
    }

    public function test_selected_member_is_notified_once_even_with_duplicate_names_and_retries(): void
    {
        Queue::fake();
        $actor = $this->member('Author');
        $target = $this->member('Same Name');
        $other = $this->member('Same Name');
        $this->follow($actor, $target);
        $this->follow($actor, $other);
        $post = Post::create(['author_id' => $actor->id, 'body' => 'Discussion', 'visibility' => 'public', 'status' => 'published']);
        $url = '/posts/'.$post->id.'/comments';
        $payload = ['body' => '😀 @Same Name thanks', 'mentions' => [['id' => $target->id, 'start' => 3]], 'submission_key' => (string) Str::uuid()];
        $id = $this->actingAs($actor)->postJson($url, $payload)->assertCreated()->assertJsonPath('comment.mentions.0.id', $target->id)->json('comment.id');
        $this->postJson($url, $payload)->assertOk();
        $this->postJson($url, [...$payload, 'mentions' => [['id' => $other->id, 'start' => 3]]])->assertStatus(409);
        $this->assertDatabaseHas('notifications', ['notifiable_id' => $target->id, 'type' => 'mention', 'event_key' => 'comment:'.$id]);
        app(ActivityNotifier::class)->forComment(Comment::findOrFail($id));
        $this->assertSame(1, DB::table('notifications')->where('event_key', 'comment:'.$id)->count());
        $this->actingAs($target)->getJson('/notifications/feed')->assertOk()->assertJsonCount(1, 'items');
        $this->actingAs($other)->getJson('/notifications/feed')->assertOk()->assertJsonCount(0, 'items');
    }

    public function test_replying_to_a_staff_members_comment_keeps_the_prefilled_mention(): void
    {
        Queue::fake();
        $actor = $this->member('Author');
        $staff = User::factory()->create(['name' => 'Staff Person', 'is_admin' => true]);
        $post = Post::create(['author_id' => $actor->id, 'body' => 'Discussion', 'visibility' => 'public', 'status' => 'published']);
        $root = $post->comments()->create(['author_id' => $staff->id, 'body' => 'Root']);

        $this->actingAs($actor)->postJson('/posts/'.$post->id.'/comments', ['body' => '@Staff Person thanks', 'parent_id' => $root->id, 'reply_to_id' => $root->id,
            'mentions' => [['id' => $staff->id, 'start' => 0]]])->assertCreated()->assertJsonPath('comment.mentions.0.id', $staff->id);
    }

    public function test_nested_reply_mentions_actual_target_without_follow_and_rejects_unrelated_targets(): void
    {
        Queue::fake();
        $actor = $this->member('Author');
        $target = $this->member('Reply Author');
        $stranger = $this->member('Stranger');
        $post = Post::create(['author_id' => $actor->id, 'body' => 'Discussion', 'visibility' => 'public', 'status' => 'published']);
        $root = $post->comments()->create(['author_id' => $actor->id, 'body' => 'Root']);
        $child = $post->comments()->create(['author_id' => $target->id, 'parent_id' => $root->id, 'body' => 'Reply']);
        $otherRoot = $post->comments()->create(['author_id' => $stranger->id, 'body' => 'Unrelated thread']);
        $url = '/posts/'.$post->id.'/comments';
        $id = $this->actingAs($actor)->postJson($url, ['body' => '@Reply Author thanks', 'parent_id' => $root->id, 'reply_to_id' => $child->id, 'mentions' => [['id' => $target->id, 'start' => 0]]])->assertCreated()->json('comment.id');
        $this->assertDatabaseHas('notifications', ['notifiable_id' => $target->id, 'type' => 'mention', 'event_key' => 'comment:'.$id]);
        $this->postJson($url, ['body' => '@Stranger thanks', 'parent_id' => $root->id, 'reply_to_id' => $otherRoot->id, 'mentions' => [['id' => $stranger->id, 'start' => 0]]])->assertUnprocessable();
        $this->postJson($url, ['body' => 'Edited name', 'parent_id' => $root->id, 'reply_to_id' => $child->id, 'mentions' => [['id' => $target->id, 'start' => 0]]])->assertUnprocessable();
        $this->postJson($url, ['body' => '@Stranger plain text'])->assertCreated();
        $this->assertDatabaseMissing('notifications', ['notifiable_id' => $stranger->id, 'type' => 'mention']);
    }

    public function test_reply_and_mention_of_same_member_share_one_notification_and_respect_preferences(): void
    {
        Queue::fake();
        $actor = $this->member('Author');
        $target = $this->member('Target');
        $post = Post::create(['author_id' => $target->id, 'body' => 'Discussion', 'visibility' => 'public', 'status' => 'published']);
        $root = $post->comments()->create(['author_id' => $target->id, 'body' => 'Root']);
        $url = '/posts/'.$post->id.'/comments';
        $payload = ['body' => '@Target thanks', 'parent_id' => $root->id, 'mentions' => [['id' => $target->id, 'start' => 0]]];
        $id = $this->actingAs($actor)->postJson($url, $payload)->assertCreated()->json('comment.id');
        $this->assertSame(1, DB::table('notifications')->where('event_key', 'comment:'.$id)->count());
        $this->assertDatabaseHas('notifications', ['notifiable_id' => $target->id, 'event_key' => 'comment:'.$id, 'type' => 'mention']);
        $target->forceFill(['account_preferences' => ['communityNotify' => false]])->save();
        $id = $this->postJson($url, $payload)->assertCreated()->json('comment.id');
        $this->assertDatabaseMissing('notifications', ['event_key' => 'comment:'.$id]);
    }
}
