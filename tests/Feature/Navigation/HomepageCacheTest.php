<?php

namespace Tests\Feature\Navigation;

use App\Models\CommunityEvent;
use App\Models\HomePageContent;
use App\Models\LearningCourse;
use App\Models\Post;
use App\Models\User;
use App\Support\Home\PublicHomepageCache;
use Illuminate\Http\Request;
use Illuminate\Routing\Route;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Inertia\Testing\AssertableInertia as Assert;
use Tests\TestCase;

final class HomepageCacheTest extends TestCase
{
    // A committed database is essential: RefreshDatabase's enclosing transaction
    // would correctly bypass the shared cache. Run only on the guarded test DB.
    public function test_committed_homepage_cache_security_expiry_and_rebuild(): void
    {
        require_once base_path('scripts/phase3/guard.php');
        phase3AssertTestDatabase();
        $this->artisan('migrate:fresh')->assertExitCode(0);
        $this->withoutVite();
        config([
            'homepage-cache.enabled' => true,
            'cache.default' => getenv('PHASE3_TEST_REDIS') === '1' ? 'redis' : 'array',
            'pmwaypoint.demo_content_enabled' => false,
            'community.engagement_stats_reads' => false,
            'community.engagement_stats_writes' => false,
            'community.engagement_type_reads' => false,
            'community.engagement_write_gate' => false,
            'inertia.ssr.enabled' => false,
        ]);
        $this->freezeTime();
        $author = User::factory()->create(['name' => 'Phase3 public author']);
        $author->profile()->create(['visibility' => 'public', 'role' => 'Visible role']);
        $post = Post::create(['author_id' => $author->id, 'body' => 'Phase3 public body', 'status' => 'published', 'visibility' => 'public', 'published_at' => now()]);
        $course = LearningCourse::query()->create([
            'slug' => 'phase3-security-course', 'title' => 'Phase3 course', 'summary' => 'Public summary', 'overview' => 'Private lesson',
            'category' => 'Project Management', 'level' => 'Beginner', 'minutes' => 30, 'thumbnail' => 1,
            'access_tier' => 'free', 'is_published' => true, 'sort_order' => 0, 'objectives' => [], 'outline' => [], 'lessons' => [],
        ]);
        $event = CommunityEvent::query()->create(['slug' => 'phase3-event', 'title' => 'Phase3 event', 'description' => 'Public description', 'category' => 'Workshop', 'starts_at' => now()->addSeconds(10), 'format' => 'online', 'host' => 'PMwaypoint', 'status' => 'published']);
        HomePageContent::query()->updateOrCreate(['key' => 'home'], ['content' => ['homepage_v2' => [
            'courses' => ['enabled' => true, 'limit' => 8], 'community' => ['enabled' => true, 'limit' => 2],
            'members' => ['enabled' => true, 'featured_ids' => [$author->id]], 'events' => ['enabled' => true, 'limit' => 4],
        ]]]);
        HomePageContent::query()->updateOrCreate(['key' => 'page_visibility'], ['content' => []]);
        $this->get('/')->assertOk()->assertInertia(fn (Assert $p) => $p->component('public/Home')
            ->where('posts.0.id', $post->id)->where('posts.0.author.profile.role', 'Visible role')
            ->where('members.0.id', $author->id)->where('courses.0.slug', $course->slug)->where('events.0.slug', $event->slug));
        DB::enableQueryLog();
        DB::flushQueryLog();
        $this->get('/')->assertOk()->assertInertia(fn (Assert $p) => $p->where('posts.0.id', $post->id)->where('members.0.id', $author->id));
        $sql = array_column(DB::getQueryLog(), 'query');
        DB::disableQueryLog();
        $this->assertLessThanOrEqual(2, count($sql), implode("\n", $sql));
        $this->assertStringContainsString('homepage_cache_generations', implode("\n", $sql));
        $this->assertStringContainsString('home_page_contents', implode("\n", $sql));

        $version = app(\App\Http\Middleware\HandleInertiaRequests::class)->version(Request::create('/'));
        DB::enableQueryLog(); DB::flushQueryLog();
        $this->get('/', ['X-Inertia' => 'true', 'X-Inertia-Version' => $version ?? '', 'X-Inertia-Partial-Component' => 'public/Home', 'X-Inertia-Partial-Data' => 'courses'])
            ->assertOk()->assertJsonMissingPath('props.posts')->assertJsonMissingPath('props.members')->assertJsonMissingPath('props.events');
        $partial = implode("\n", array_column(DB::getQueryLog(), 'query'));
        DB::disableQueryLog();
        $this->assertDoesNotMatchRegularExpression('/\b(posts|profiles|community_events|learning_courses)\b/', $partial);

        // Raw/bulk writes have no Eloquent or Redis invalidation callbacks.
        DB::table('profiles')->where('user_id', $author->id)->update(['field_visibility' => json_encode(['current_job_title' => 'private', 'full_name' => 'private'])]);
        $this->get('/')->assertOk()->assertInertia(fn (Assert $p) => $p->where('posts.0.author.profile.role', null)->where('members.0.name', 'PMwaypoint member')->where('members.0.profile.role', null));
        DB::table('profiles')->where('user_id', $author->id)->update(['visibility' => 'private']);
        $this->get('/')->assertOk()->assertInertia(fn (Assert $p) => $p->where('posts.0.author.profile', null)->where('posts.0.author.profile_url', null)->has('members', 0));
        DB::table('profiles')->where('user_id', $author->id)->update(['visibility' => 'public']);
        DB::table('users')->where('id', $author->id)->update(['status' => 'suspended']);
        $this->get('/')->assertOk()->assertInertia(fn (Assert $p) => $p->where('posts.0.author.profile_url', null)->has('members', 0));
        DB::table('posts')->where('id', $post->id)->update(['status' => 'archived']);
        DB::table('learning_courses')->where('id', $course->id)->update(['is_published' => false]);
        $this->get('/')->assertOk()->assertInertia(fn (Assert $p) => $p->has('posts', 0)->where('courses.0.slug', fn ($slug) => $slug !== $course->slug));
        $this->travel(11)->seconds();
        $this->get('/')->assertOk()->assertInertia(fn (Assert $p) => $p->has('events', 0));

        // No cache purge is needed for a committed page switch, even with Redis down.
        DB::table('home_page_contents')->where('key', 'page_visibility')->update(['content' => json_encode(['events' => ['enabled' => false, 'reason' => 'Phase3 hidden']])]);
        $this->getJson('/events')->assertStatus(503)->assertJsonPath('code', 'page_unavailable');
        $this->get('/')->assertOk()->assertInertia(fn (Assert $p) => $p->has('events', 0));
        $generation = DB::table('homepage_cache_generations')->where('scope', 'posts')->value('version');
        DB::beginTransaction();
        try {
            DB::table('posts')->where('id', $post->id)->update(['status' => 'published']);
            $this->assertNotEquals($generation, DB::table('homepage_cache_generations')->where('scope', 'posts')->value('version'));
        } finally {
            DB::rollBack();
        }
        $this->assertEquals($generation, DB::table('homepage_cache_generations')->where('scope', 'posts')->value('version'));
        $this->get('/')->assertOk()->assertInertia(fn (Assert $p) => $p->has('posts', 0));

        // Authenticated viewers never consume shared guest projections.
        $admin = User::factory()->create(['is_admin' => true, 'onboarding_step' => 3]);
        $this->actingAs($admin)->get('/')->assertOk()->assertInertia(fn (Assert $p) => $p->where('auth.user.id', $admin->id));
        Auth::logout();
        $this->get('/')->assertOk()->assertInertia(fn (Assert $p) => $p->where('auth.user', null));

        $this->bindGuestRequest();
        $builds = 0;
        $first = PublicHomepageCache::preview('courses', [12, 'empty-test'], function () use (&$builds): array { $builds++; return []; });
        $second = PublicHomepageCache::preview('courses', [12, 'empty-test'], function () use (&$builds): array { $builds++; return ['wrong']; });
        $this->assertSame([], $first);
        $this->assertSame([], $second);
        $this->assertSame(1, $builds);

        $this->bindGuestRequest();
        $result = PublicHomepageCache::preview('courses', [12, 'race-test'], function () use ($course): array {
            DB::table('learning_courses')->where('id', $course->id)->update(['title' => 'New committed title']);
            return ['old'];
        });
        $this->assertSame([], $result, 'A conflicting builder must not publish old data.');
        $this->bindGuestRequest();
        $this->assertSame(['new'], PublicHomepageCache::preview('courses', [12, 'race-test'], fn () => ['new']));

        $this->bindGuestRequest();
        $result = PublicHomepageCache::preview('courses', [12, 'lock-test'], function (): array {
            $this->assertSame([], PublicHomepageCache::preview('courses', [12, 'lock-test'], fn () => throw new \RuntimeException('Unexpected second builder')));
            return ['owner'];
        });
        $this->assertSame(['owner'], $result);

        $this->bindGuestRequest();
        $this->assertSame([], PublicHomepageCache::preview('courses', [12, 'db-failure'], fn () => throw new \RuntimeException('Simulated read failure')));
        $manager = Cache::getFacadeRoot();
        try {
            Cache::shouldReceive('store')->andThrow(new \RuntimeException('Simulated Redis outage'));
            $this->bindGuestRequest();
            $this->assertSame([], PublicHomepageCache::preview('posts', [2, 'outage'], fn () => ['must not be read']));
            $this->assertSame(['live'], PublicHomepageCache::configuration('phase3-outage', 300, fn () => ['live']));
            // The page gate itself is independent of Redis.
            $this->assertFalse(\App\Support\Admin\PageVisibility::available('/events'));
        } finally {
            Cache::swap($manager);
        }
        $this->travelBack();
    }

    private function bindGuestRequest(): void
    {
        $request = Request::create('/');
        $request->setRouteResolver(fn () => (new Route(['GET'], '/', fn () => null))->name('home'));
        $request->setUserResolver(fn () => null);
        app()->instance('request', $request);
    }
}
