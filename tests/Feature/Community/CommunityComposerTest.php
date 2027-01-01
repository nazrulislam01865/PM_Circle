<?php

namespace Tests\Feature\Community;

use App\Models\Post;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

final class CommunityComposerTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->withoutVite();
        config([
            'community.engagement_stats_reads' => false,
            'community.engagement_stats_writes' => false,
            'community.engagement_write_gate' => false,
            'pm-ai.post_check_enabled' => false,
            'pmwaypoint.email_verification_required' => true,
        ]);
    }

    public function test_community_submission_returns_to_discussions_and_home_default_is_preserved(): void
    {
        $member = User::factory()->create(['onboarding_step' => 3]);
        $data = ['body' => 'Sharing a lesson from my project.', 'topic' => 'From my project'];

        $this->actingAs($member)->post('/posts', [...$data, 'return_to' => 'community'])
            ->assertRedirect(route('community.index'));
        $this->assertDatabaseHas('posts', ['author_id' => $member->id, 'body' => $data['body'], 'status' => 'published']);
        $this->post('/posts', [...$data, 'return_to' => 'dashboard'])->assertRedirect(route('dashboard'));
        $this->post('/posts', $data)->assertRedirect(route('dashboard'));
        $this->postJson('/posts', [...$data, 'return_to' => 'https://example.com'])->assertUnprocessable()->assertJsonValidationErrors('return_to');
        $this->assertSame(3, Post::query()->where('author_id', $member->id)->count());
    }

    public function test_home_accepts_the_community_post_fields_and_filters_its_feed_like_community(): void
    {
        $member = User::factory()->create(['onboarding_step' => 3]);
        $this->actingAs($member);
        $this->post('/posts', ['body' => 'Agile sprint review tips.', 'title' => 'Sprint reviews', 'topic' => 'Question', 'growth_topic' => 'Agile & Scrum', 'return_to' => 'dashboard'])
            ->assertRedirect(route('dashboard'));
        $this->post('/posts', ['body' => 'Leading a remote team.', 'topic' => 'Experience', 'growth_topic' => 'Leadership & People Management', 'return_to' => 'dashboard']);
        $agile = Post::query()->where('title', 'Sprint reviews')->firstOrFail();
        $this->assertSame(['Agile & Scrum'], $agile->tags);

        foreach ([false, true] as $progressive) {
            config(['community.progressive_dashboard_enabled' => $progressive]);
            $root = $progressive ? 'feed' : 'dashboard';
            $this->get('/dashboard')->assertOk()->assertInertia(fn ($page) => $page->has($root.'.posts', 2)
                ->where($root.'.feedFilters.sort', 'newest')->has('growthTopics')->has('growthFormats'));
            foreach (['topic=Question', 'tag=Agile+%26+Scrum', 'search=sprint', 'tag=Agile+%26+Scrum&sort=liked'] as $query) {
                $this->get('/dashboard?'.$query)->assertOk()->assertInertia(fn ($page) => $page
                    ->has($root.'.posts', 1)->where($root.'.posts.0.id', $agile->id));
            }
        }
        $this->get('/dashboard?sort=unknown')->assertSessionHasErrors('sort');
    }

    public function test_loading_more_on_home_keeps_the_selected_filters(): void
    {
        $member = User::factory()->create(['onboarding_step' => 3]);
        foreach (range(1, 50) as $number) {
            Post::query()->forceCreate(['author_id' => $member->id, 'body' => 'Post '.$number, 'topic' => 'Question', 'status' => 'published',
                'visibility' => 'public', 'tags' => [$number % 2 ? 'Agile & Scrum' : 'Leadership & People Management'], 'published_at' => now()->subMinutes($number)]);
        }
        config(['community.progressive_dashboard_enabled' => true]);
        $cursor = null;
        $this->actingAs($member)->get('/dashboard?tag=Agile+%26+Scrum')->assertInertia(function ($page) use (&$cursor) {
            $cursor = $page->toArray()['props']['feed']['feedPage']['next_cursor'];

            return $page->has('feed.posts', 20);
        });
        $more = $this->getJson('/community/feed-page?'.http_build_query(['context' => 'dashboard', 'tab' => 'all', 'topic' => 'All', 'tag' => 'Agile & Scrum', 'cursor' => $cursor]))
            ->assertOk()->assertJsonCount(5, 'data');
        $this->assertSame([['Agile & Scrum']], collect($more->json('data'))->pluck('tags')->unique()->values()->all());
    }

    public function test_background_reads_do_not_exhaust_post_submission_quota(): void
    {
        $member = User::factory()->create(['onboarding_step' => 3]);
        $this->actingAs($member);

        for ($i = 0; $i < 12; $i++) {
            $this->getJson(route('posts.check-feed'))->assertOk();
            $this->getJson(route('notifications.feed'))->assertOk();
        }

        $this->post(route('posts.store'), ['body' => 'A new discussion.', 'topic' => 'From my project'])
            ->assertRedirect(route('dashboard'));
        $this->assertDatabaseHas('posts', ['author_id' => $member->id, 'body' => 'A new discussion.']);
    }

    public function test_post_throttle_preserves_inertia_composer_errors_and_json_retry_header(): void
    {
        $member = User::factory()->create(['onboarding_step' => 3]);
        $this->actingAs($member);

        for ($i = 0; $i < 10; $i++) {
            $this->postJson(route('posts.store'), ['topic' => 'invalid'])->assertUnprocessable();
        }

        foreach (['dashboard' => 'dashboard', 'community' => 'community.index'] as $returnTo => $route) {
            $this->withHeader('X-Inertia', 'true')
                ->post(route('posts.store'), ['body' => 'Draft content.', 'topic' => 'From my project', 'return_to' => $returnTo])
                ->assertStatus(303)->assertRedirect(route($route))
                ->assertHeader('Retry-After')->assertSessionHasErrors('body');
            $this->assertStringContainsString('Too many post requests. Try again in ', session('errors')->first('body'));
        }

        $this->postJson(route('posts.store'), ['body' => 'Draft content.', 'topic' => 'From my project'])
            ->assertStatus(429)->assertHeader('Retry-After');
        $this->getJson(route('posts.check-feed'))->assertOk();
        $this->assertDatabaseMissing('posts', ['author_id' => $member->id, 'body' => 'Draft content.']);

        $other = User::factory()->create(['onboarding_step' => 3]);
        $this->actingAs($other)->post(route('posts.store'), ['body' => 'Another member.', 'topic' => 'From my project'])
            ->assertRedirect(route('dashboard'));
    }

    public function test_private_moderation_status_is_only_returned_to_eligible_owner(): void
    {
        $member = User::factory()->create(['onboarding_step' => 3]);
        $other = User::factory()->create(['onboarding_step' => 3]);
        $post = $member->posts()->create([
            'body' => 'A private pending discussion.', 'topic' => 'From my project',
            'visibility' => 'public', 'status' => 'pending_check',
        ]);
        $this->get('/community')->assertOk()->assertInertia(fn ($page) => $page
            ->component('community/Feed')->where('postChecks', null));
        $this->actingAs($other)->get('/community')->assertOk()->assertInertia(fn ($page) => $page
            ->has('postChecks.posts', 0));
        $this->actingAs($member)->get('/community')->assertOk()->assertInertia(fn ($page) => $page
            ->has('postChecks.posts', 1)->where('postChecks.posts.0.id', $post->id)
            ->has('posts.data', 0));
        $unverified = User::factory()->unverified()->create(['onboarding_step' => 3]);
        $this->actingAs($unverified)->get('/community')->assertOk()->assertInertia(fn ($page) => $page
            ->where('postChecks', null));
    }
}
