<?php

namespace Tests\Feature\Community;

use App\Domain\AI\Jobs\CheckCommunityPost;
use App\Domain\AI\Jobs\CheckCommunityComment;
use App\Domain\Community\Actions\PublishPost;
use App\Domain\Community\Queries\PostCheckFeed;
use App\Domain\Community\Services\PostCheckPolicy;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Queue;
use Tests\TestCase;

final class PostAiCheckerTest extends TestCase
{
    use RefreshDatabase;

    public function test_normal_posts_and_comments_publish_without_ai(): void
    {
        Queue::fake();
        Http::fake();
        $author = User::factory()->create(['onboarding_step' => 3, 'email_verified_at' => now()]);
        $post = app(PublishPost::class)->execute($author, ['body' => 'A useful project lesson.', 'topic' => 'From my project', 'visibility' => 'public']);
        $this->assertSame('published', $post->status);
        $this->actingAs($author)->postJson('/posts/'.$post->id.'/comments', ['body' => 'Helpful discussion.'])->assertCreated();
        Queue::assertNotPushed(CheckCommunityPost::class);
        Queue::assertNotPushed(CheckCommunityComment::class);
        $this->assertDatabaseCount('post_check_runs', 0);
        $this->assertDatabaseCount('comment_check_runs', 0);
        Http::assertNothingSent();
    }

    public function test_anonymous_posts_remain_private_until_manual_review(): void
    {
        Queue::fake();
        Http::fake();
        $author = User::factory()->create(['onboarding_step' => 3, 'email_verified_at' => now()]);
        $other = User::factory()->create(['onboarding_step' => 3]);
        $post = app(PublishPost::class)->execute($author, ['body' => 'An anonymous discussion.', 'topic' => 'From my project', 'visibility' => 'public', 'is_anonymous' => true]);
        $this->assertSame('pending_review', $post->status);
        $this->assertNull($post->published_at);
        $this->assertSame($post->id, app(PostCheckFeed::class)->forMember($author->id)['posts'][0]['id']);
        $this->assertSame([], app(PostCheckFeed::class)->forMember($other->id)['posts']);
        Queue::assertNotPushed(CheckCommunityPost::class);
        Http::assertNothingSent();
    }

    public function test_existing_restrictions_are_preserved(): void
    {
        $author = User::factory()->create(['onboarding_step' => 3, 'email_verified_at' => now()]);
        DB::table('post_check_restrictions')->insert(['user_id' => $author->id, 'blocked_until' => now()->addDay(), 'created_at' => now(), 'updated_at' => now()]);
        $this->assertNotNull(app(PostCheckPolicy::class)->restrictionUntil($author->id));
        $this->actingAs($author)->postJson('/posts', ['body' => 'New post', 'topic' => 'From my project'])->assertUnprocessable();
    }
}
