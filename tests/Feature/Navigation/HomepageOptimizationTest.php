<?php

namespace Tests\Feature\Navigation;

use App\Domain\Learning\Queries\DemoCourseCatalog;
use App\Models\HomePageContent;
use App\Models\LearningCourse;
use App\Models\Post;
use App\Models\User;
use App\Services\Learning\CatalogSettings;
use App\Support\Admin\ModuleControl;
use App\Support\Admin\PageVisibility;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

final class HomepageOptimizationTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->withoutVite();
        config([
            'pmwaypoint.demo_content_enabled' => false,
            'community.engagement_stats_reads' => false,
            'community.engagement_stats_writes' => false,
            'community.engagement_type_reads' => false,
            'community.engagement_write_gate' => false,
        ]);
    }

    private function queries(callable $request): array
    {
        DB::flushQueryLog();
        DB::enableQueryLog();
        try {
            $request();
            return array_column(DB::getQueryLog(), 'query');
        } finally {
            DB::disableQueryLog();
            DB::flushQueryLog();
        }
    }

    private function sections(array $changes): void
    {
        $home = HomePageContent::query()->firstOrCreate(['key' => 'home'], ['content' => []]);
        $content = $home->content;
        foreach ($changes as $key => $enabled) {
            $content['homepage_v2'][$key] = array_replace($content['homepage_v2'][$key] ?? [], ['enabled' => $enabled]);
        }
        $home->update(['content' => $content]);
    }

    private function partial(string $props): array
    {
        $version = app(\App\Http\Middleware\HandleInertiaRequests::class)->version(\Illuminate\Http\Request::create('/'));
        return ['X-Inertia' => 'true', 'X-Inertia-Version' => $version ?? '', 'X-Inertia-Partial-Component' => 'public/Home', 'X-Inertia-Partial-Data' => $props];
    }

    public function test_courses_only_partial_reload_skips_unrelated_sections_and_preserves_shared_visibility(): void
    {
        $this->sections(['courses' => true, 'community' => true, 'members' => true, 'events' => true]);
        $this->get('/')->assertOk();
        $sql = $this->queries(fn () => $this->get('/', $this->partial('courses,courseCardButton'))->assertOk()
            ->assertJsonStructure(['props' => ['courses', 'courseCardButton', 'branding', 'pageVisibility']])
            ->assertJsonMissingPath('props.posts')->assertJsonMissingPath('props.members')->assertJsonMissingPath('props.events'));
        $this->assertDoesNotMatchRegularExpression('/\b(posts|post_reactions|profiles|community_events|master_data_options)\b/i', implode("\n", $sql));
        $this->assertCount(1, array_filter($sql, fn ($query) => str_contains($query, 'learning_courses')));
    }

    public function test_warm_config_is_reused_and_changes_invalidate_without_loading_disabled_sections(): void
    {
        $this->sections(['courses' => true, 'community' => true, 'members' => true, 'events' => true]);
        $this->get('/')->assertOk();
        $this->sections(['courses' => false, 'community' => false, 'members' => false, 'events' => false]);
        $this->get('/')->assertOk()->assertInertia(fn ($page) => $page->component('public/Home')
            ->has('courses', 0)->has('posts', 0)->has('members', 0)->has('events', 0)
            ->where('courseCardButton', null)->where('content.events.enabled', false));
        $sql = $this->queries(fn () => $this->get('/')->assertOk());
        $this->assertDoesNotMatchRegularExpression('/\b(home_page_contents|learning_catalog_settings|learning_courses|posts|post_reactions|profiles|community_events|master_data_options)\b/i', implode("\n", $sql));

        $settings = app(CatalogSettings::class);
        $before = $settings->get();
        $settings->save([...$before, 'detail_button' => 'Explore course']);
        $this->assertSame('Explore course', $settings->get()['detail_button']);
        $this->sections(['courses' => true]);
        $this->get('/')->assertOk()->assertInertia(fn ($page) => $page->where('courseCardButton', 'Explore course'));
    }

    public function test_home_shows_only_public_cards_when_learning_is_closed(): void
    {
        $this->sections(['courses' => true]);
        HomePageContent::updateOrCreate(['key' => ModuleControl::KEY], [
            'content' => ['courses' => ['public' => false, 'members' => false, 'message' => 'Closed']],
        ]);
        PageVisibility::clearCache();
        LearningCourse::query()->update(["is_published" => false]);
        foreach ([false, true] as $published) {
            LearningCourse::create([
                'slug' => $published ? 'published' : 'draft', 'title' => $published ? 'Published' : 'Draft',
                'summary' => 'Public summary', 'overview' => 'Private material', 'category' => 'Planning',
                'level' => 'Beginner', 'minutes' => 30, 'thumbnail' => 2, 'access_tier' => 'free',
                'is_published' => $published, 'sort_order' => 0, 'objectives' => [], 'outline' => [], 'lessons' => [],
            ]);
        }
        $this->get('/')->assertOk()->assertInertia(fn ($page) => $page
            ->has('courses', 0)->has('coursePreviews', 1)
            ->where('coursePreviews.0.title', 'Published')->where('coursePreviews.0.thumbnail', 2)
            ->missing('coursePreviews.0.slug')->missing('coursePreviews.0.lessons')->missing('coursePreviews.0.overview'));
        $this->get('/learning')->assertStatus(503);
        $this->sections(['courses' => false]);
        $this->get('/')->assertInertia(fn ($page) => $page->has('coursePreviews', 0));
    }

    public function test_bounded_preview_matches_catalog_in_one_statement(): void
    {
        $catalog = app(DemoCourseCatalog::class);
        $learner = User::factory()->create();
        $other = User::factory()->create();
        $course = LearningCourse::query()->create([
            'slug' => 'optimization-fixture', 'title' => 'Optimization fixture', 'summary' => 'Summary',
            'overview' => 'Private material', 'category' => 'Project Management', 'level' => 'Beginner',
            'minutes' => 30, 'thumbnail' => 1, 'access_tier' => 'free', 'is_published' => true,
            'sort_order' => 0, 'objectives' => [], 'outline' => [], 'lessons' => [
                ['title' => 'First lesson', 'body' => 'Private lesson body'],
                ['title' => 'Second lesson', 'body' => 'Private lesson body'],
            ],
        ]);
        DB::table('learning_demo_course_enrollments')->insert([
            'user_id' => $learner->id, 'course_slug' => $course->slug, 'created_at' => now(), 'updated_at' => now(),
        ]);
        $course->reviews()->create(['user_id' => $learner->id, 'rating' => 5, 'body' => 'Visible', 'is_published' => true]);
        $course->reviews()->create(['user_id' => $other->id, 'rating' => 1, 'body' => 'Hidden text', 'is_published' => false]);
        $course->recommendations()->attach($learner->id, ['created_at' => now()]);
        $expected = array_map(static fn (array $card): array => array_diff_key($card, array_flip(['topicTags', 'objectives', 'addedAt', 'courseId'])),
            array_slice($catalog->all(null, includeTopicTags: true), 0, 8));
        $actual = [];
        $sql = $this->queries(function () use ($catalog, &$actual): void {
            $actual = $catalog->all(null, 8);
        });
        $this->assertSame($expected, $actual);
        $this->assertSame(2, $actual[0]['lessonCount']);
        $this->assertArrayNotHasKey('lessons', $actual[0]);
        $this->assertSame(1, $actual[0]['learnerCount']);
        $this->assertSame(3.0, $actual[0]['rating']);
        $this->assertSame(2, $actual[0]['reviewCount']);
        $this->assertSame(1, $actual[0]['recommendCount']);
        $this->assertCount(1, $sql);
        $this->assertStringContainsString('WITH selected AS', $sql[0]);
    }

    public function test_post_engagement_is_batched_and_query_count_does_not_grow_with_authors(): void
    {
        $this->sections(['community' => true]);
        $author = User::factory()->create();
        $author->profile()->create(['visibility' => 'public', 'role' => 'Manager']);
        $post = Post::create(['author_id' => $author->id, 'body' => 'Homepage fixture', 'status' => 'published', 'visibility' => 'public', 'published_at' => now()]);
        foreach (['like', 'love', 'legacy_type'] as $type) {
            $post->reactions()->create(['user_id' => User::factory()->create()->id, 'type' => $type]);
        }
        $post->comments()->create(['author_id' => $author->id, 'body' => 'Visible', 'check_status' => 'approved']);
        $post->comments()->create(['author_id' => $author->id, 'body' => 'Pending', 'check_status' => 'pending_review']);
        $this->get('/')->assertOk();
        $one = $this->queries(fn () => $this->get('/', $this->partial('posts'))->assertOk()
            ->assertJsonPath('props.posts.0.id', $post->id)->assertJsonPath('props.posts.0.likes_count', 1)
            ->assertJsonPath('props.posts.0.reactions_count', 3)->assertJsonPath('props.posts.0.comments_count', 1)
            ->assertJsonPath('props.posts.0.reaction_breakdown.legacy_type', 1));
        for ($i = 0; $i < 10; $i++) {
            $member = User::factory()->create();
            $member->profile()->create(['visibility' => 'public']);
            Post::create(['author_id' => $member->id, 'body' => 'Older fixture', 'status' => 'published', 'visibility' => 'public', 'published_at' => now()->subHour()]);
        }
        $many = $this->queries(fn () => $this->get('/', $this->partial('posts'))->assertOk()->assertJsonPath('props.posts.0.id', $post->id));
        $this->assertCount(count($one), $many);
        $this->assertCount(1, array_filter($many, fn ($query) => str_contains($query, 'post_reactions')));
        $this->assertCount(4, $many); // posts + authors + profiles + grouped reactions; warm configuration.

        // A complete projection can be used only when explicitly enabled. A mismatch
        // must use exact source counts rather than a plausible but incorrect total.
        config(['community.engagement_stats_writes' => true, 'community.engagement_stats_reads' => true, 'community.engagement_type_reads' => true]);
        DB::table('post_engagement_stats')->where('post_id', $post->id)->update(['reactions_count' => 3, 'like_count' => 2, 'love_count' => 1, 'other_reactions_count' => 0]);
        foreach (['like', 'love', 'legacy_type'] as $type) {
            DB::table('post_reaction_counts')->insert(['post_id' => $post->id, 'reaction_type' => $type, 'total' => 1, 'updated_at' => now()]);
        }
        $this->get('/', $this->partial('posts'))->assertOk()
            ->assertJsonPath('props.posts.0.likes_count', 1)->assertJsonPath('props.posts.0.reactions_count', 3)
            ->assertJsonPath('props.posts.0.comments_count', 1)->assertJsonPath('props.posts.0.engagement_version', null);
    }
}
