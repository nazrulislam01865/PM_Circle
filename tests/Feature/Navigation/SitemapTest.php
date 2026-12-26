<?php

namespace Tests\Feature\Navigation;

use App\Models\HomePageContent;
use App\Models\LearningCourse;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

final class SitemapTest extends TestCase
{
    use RefreshDatabase;

    public function test_only_public_release_urls_and_canonical_origin_are_returned(): void
    {
        $this->withoutVite();
        config(['app.url' => 'https://canonical.example.test', 'newsletter.enabled' => true]);
        foreach (['public-course' => true, 'unpublished-course' => false, 'workspace-demo-course' => true] as $slug => $published) {
            LearningCourse::query()->create([
                'slug' => $slug, 'title' => $slug, 'summary' => 'A fixture', 'overview' => '', 'category' => 'Projects',
                'level' => 'Beginner', 'minutes' => 10, 'thumbnail' => 1, 'access_tier' => 'free',
                'is_published' => $published, 'sort_order' => 0, 'objectives' => [], 'outline' => [], 'lessons' => [],
            ]);
        }
        foreach (['visible-issue' => ['published', now()->subDay()], 'future-issue' => ['published', now()->addDay()], 'draft-issue' => ['pending_review', null]] as $slug => [$status, $date]) {
            DB::table('newsletter_issues')->insert([
                'mode' => 'manual', 'kind' => 'evergreen', 'status' => $status, 'category' => 'Projects',
                'entity_slug' => $slug, 'title' => $slug, 'slug' => $slug, 'summary' => 'Summary.',
                'meta_description' => 'Meta.', 'takeaways' => '[]', 'body_markdown' => 'Test.', 'sources' => '[]',
                'confidence' => 80, 'hero_alt' => 'Shapes', 'hero_style' => 'minimal', 'cover_status' => 'fallback',
                'published_at' => $date, 'created_at' => now(), 'updated_at' => now(),
            ]);
        }

        config(['launch.enabled' => true]);
        $response = $this->get('/sitemap.xml', ['Host' => 'localhost'])->assertOk()
            ->assertHeader('Content-Type', 'application/xml; charset=UTF-8')
            ->assertSee('https://canonical.example.test/home/learning/courses/public-course')
            ->assertSee('https://canonical.example.test/home/newsroom/visible-issue')
            ->assertDontSee('unpublished-course')->assertDontSee('workspace-demo-course')
            ->assertDontSee('future-issue')->assertDontSee('draft-issue')
            ->assertDontSee('/admin')->assertDontSee('/pmwayadmin')->assertDontSee('/my-learning')->assertDontSee('/lessons/')
            ->assertDontSee('/api/')->assertDontSee('http://localhost');
        $this->assertStringContainsString('no-store', $response->headers->get('Cache-Control'));
        $this->assertNotFalse(simplexml_load_string($response->getContent()));

        // An authenticated viewer must not make the public sitemap disclose a private module.
        HomePageContent::query()->updateOrCreate(['key' => 'module_control'], [
            'content' => ['newsroom' => ['public' => false, 'members' => true]],
        ]);
        $this->actingAs(User::factory()->create())->get('/sitemap.xml')->assertOk()->assertDontSee('/newsroom');
        DB::table('learning_courses')->where('slug', 'public-course')->update(['is_published' => false]);
        $this->get('/sitemap.xml')->assertOk()->assertDontSee('public-course');
        config(['launch.enabled' => false]);
        $this->get('/sitemap.xml')->assertOk()->assertSee('https://canonical.example.test/learning')->assertDontSee('/home/learning');
    }
}
