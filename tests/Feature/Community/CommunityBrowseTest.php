<?php

namespace Tests\Feature\Community;

use App\Models\Comment;
use App\Models\Post;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Inertia\Testing\AssertableInertia as Assert;
use Tests\TestCase;

/** The Community page's topic list, its Latest, Top this week and Unanswered tabs, and the drafts shared with Home. */
final class CommunityBrowseTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->withoutVite();
    }

    private function member(): User
    {
        return User::factory()->create(['status' => 'active', 'onboarding_step' => 3, 'email_verified_at' => now()]);
    }

    private function addPost(User $author, string $title, array $extra = []): Post
    {
        return Post::query()->create([...['author_id' => $author->id, 'title' => $title, 'body' => $title.' body', 'topic' => 'Discussion',
            'tags' => ['Agile & Scrum'], 'status' => 'published', 'visibility' => 'public', 'published_at' => now()->subHour()], ...$extra]);
    }

    private function comment(Post $post, User $user): void
    {
        Comment::query()->forceCreate(['post_id' => $post->id, 'author_id' => $user->id, 'body' => 'A reply']);
    }

    private function titles(string $query): array
    {
        return array_column($this->get('/community'.$query)->assertOk()->viewData('page')['props']['posts']['data'], 'title');
    }

    public function test_tabs_order_and_limit_posts(): void
    {
        $author = $this->member();
        $quiet = $this->addPost($author, 'Quiet');
        $busy = $this->addPost($author, 'Busy', ['published_at' => now()->subDays(3)]);
        $old = $this->addPost($author, 'Old', ['published_at' => now()->subDays(9)]);
        $this->addPost($author, 'Closed', ['published_at' => now()->subDays(2)])->forceFill(['comments_closed' => true])->save();
        $this->comment($busy, $author);
        $this->comment($busy, $author);
        $this->comment($old, $author);
        DB::table('post_reactions')->insert(['post_id' => $quiet->id, 'user_id' => $author->id, 'type' => 'clap', 'created_at' => now(), 'updated_at' => now()]);

        $this->assertSame(['Quiet', 'Closed', 'Busy', 'Old'], $this->titles(''));
        $this->assertSame(['Quiet', 'Closed', 'Busy', 'Old'], $this->titles('?view=for-you'));
        $this->assertSame(['Busy', 'Quiet', 'Closed'], $this->titles('?view=top'));
        $this->assertSame(['Quiet'], $this->titles('?view=unanswered'));
        // A post nobody else can open cannot be waiting for a reply.
        $this->addPost($author, 'Mine', ['visibility' => 'only_me']);
        $this->actingAs($author);
        $this->assertSame(['Quiet'], $this->titles('?view=unanswered'));
        $this->getJson('/community?view=other')->assertUnprocessable();
    }

    public function test_post_in_focus_is_the_busiest_conversation_whatever_the_filters(): void
    {
        $author = $this->member();
        $focus = fn (string $query = '') => $this->get('/community'.$query)->assertOk()->viewData('page')['props']['focusPost'];
        $old = $this->addPost($author, 'Old talk', ['published_at' => now()->subDays(30)]);
        $this->addPost($author, 'Silent');
        $this->assertNull($focus());

        $this->comment($old, $author);
        Comment::query()->update(['created_at' => now()->subDays(20)]);
        $this->assertSame('Old talk', $focus()['title']);

        $busy = $this->addPost($author, 'Busy', ['published_at' => now()->subDays(3)]);
        $this->comment($busy, $author);
        $this->comment($busy, $author);
        $private = $this->addPost($author, 'Mine', ['visibility' => 'only_me']);
        foreach (range(1, 3) as $ignored) $this->comment($private, $author);
        $this->actingAs($author);
        foreach (['', '?search=Silent', '?tag=Leadership', '?view=unanswered'] as $query) {
            $this->assertSame(['Busy', 2], [$focus($query)['title'], $focus($query)['comments_count']]);
        }
    }

    public function test_top_this_week_pages_without_repeats(): void
    {
        $author = $this->member();
        foreach (range(1, 25) as $number) $this->addPost($author, 'Post '.$number, ['published_at' => now()->subMinutes($number)]);
        $first = $this->get('/community?view=top')->assertOk()->viewData('page')['props']['posts'];
        $next = $this->getJson('/community/feed-page?'.http_build_query(['view' => 'top', 'cursor' => $first['next_cursor']]))->assertOk()->json('data');
        $this->assertCount(25, array_unique([...array_column($first['data'], 'id'), ...array_column($next, 'id')]));
    }

    public function test_community_is_browsed_by_numbered_pages(): void
    {
        $author = $this->member();
        foreach (range(1, 45) as $number) $this->addPost($author, 'Post '.$number, ['published_at' => now()->subMinutes($number)]);
        $read = fn (string $query = '') => $this->get('/community'.$query)->assertOk()->viewData('page')['props']['posts'];
        foreach (['', '&view=top', '&view=unanswered'] as $view) {
            $pages = array_map(fn (int $page) => $read('?page='.$page.$view), [1, 2, 3]);
            $this->assertSame([20, 20, 5], array_map(fn (array $page) => count($page['data']), $pages));
            $this->assertCount(45, array_unique(array_merge(...array_map(fn (array $page) => array_column($page['data'], 'id'), $pages))));
            $this->assertSame([3, 45], [$pages[2]['last_page'], $pages[2]['total']]);
        }
        $this->assertSame('Post 21', $read('?page=2')['data'][0]['title']);
        $this->assertSame(3, $read('?page=99')['current_page']);
        $this->assertSame(1, $read('?search=Post+45')['last_page']);
        $this->getJson('/community?page=0')->assertUnprocessable();
    }

    public function test_topic_counts_match_what_the_viewer_can_open(): void
    {
        $author = $this->member();
        $this->addPost($author, 'Public');
        $this->addPost($author, 'Members', ['visibility' => 'members']);
        $this->addPost($author, 'Mine', ['visibility' => 'only_me']);
        $this->addPost($author, 'General', ['topic' => 'General Post', 'tags' => null]);

        $this->get('/community')->assertInertia(fn (Assert $page) => $page->where('topicCounts.All', 2)->where('topicCounts.Agile & Scrum', 1));
        $this->actingAs($author)->get('/community')->assertInertia(fn (Assert $page) => $page->where('topicCounts.All', 4)->where('topicCounts.Agile & Scrum', 3));
        $this->actingAs($this->member())->get('/community')->assertInertia(fn (Assert $page) => $page->where('topicCounts.All', 3)->where('topicCounts.Agile & Scrum', 2));
    }

    public function test_a_draft_saved_on_home_opens_on_both_pages_for_its_author_only(): void
    {
        $author = $this->member();
        $this->actingAs($author)->post('/posts', ['body' => 'Unfinished', 'topic' => 'General Post', 'save_as_draft' => '1', 'return_to' => 'dashboard'])->assertRedirect(route('dashboard'));
        foreach (['/dashboard', '/community'] as $url) {
            $this->get($url)->assertOk()->assertInertia(fn (Assert $page) => $page->has('drafts', 1)->where('drafts.0.body', 'Unfinished'));
        }
        $this->actingAs($this->member())->get('/dashboard')->assertInertia(fn (Assert $page) => $page->has('drafts', 0));
    }
}
