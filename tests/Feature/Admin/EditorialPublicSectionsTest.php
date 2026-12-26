<?php

namespace Tests\Feature\Admin;

use App\Models\User;
use App\Support\Admin\PublicPageContent;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\DB;
use Inertia\Testing\AssertableInertia as Assert;
use Tests\TestCase;

final class EditorialPublicSectionsTest extends TestCase
{
    use RefreshDatabase;

    public function test_sections_persist_in_real_admin_and_published_articles_stay_independent(): void
    {
        $this->withoutVite();
        config(['newsletter.enabled' => true, 'insights.enabled' => true]);
        DB::table('newsletter_issues')->insert([
            'mode' => 'manual', 'kind' => 'news', 'status' => 'published', 'category' => 'Operations',
            'entity_slug' => 'reader', 'title' => 'Editorial record', 'slug' => 'editorial-record',
            'summary' => 'Editor summary', 'meta_description' => 'Meta', 'takeaways' => '[]',
            'body_markdown' => 'Editorial content', 'sources' => '[]', 'confidence' => 80,
            'hero_alt' => 'Editorial image', 'hero_style' => 'minimal', 'cover_status' => 'fallback',
            'published_at' => now()->subMinute(), 'created_at' => now(), 'updated_at' => now(),
        ]);
        DB::table('trend_articles')->insert([
            'slug' => 'separate-insight', 'title' => 'Separate insight', 'summary' => 'Report summary',
            'body_markdown' => 'Original report text', 'category' => 'Operations', 'status' => 'published',
            'listed' => true, 'ai_generated' => true, 'published_at' => now()->subMinute(),
            'created_at' => now(), 'updated_at' => now(),
        ]);
        $admin = User::factory()->create(['is_admin' => true, 'status' => 'active', 'email_verified_at' => now(), 'onboarding_step' => 3]);
        foreach (['newsroom' => 'newsroom', 'trends' => 'insights'] as $key => $slug) {
            PublicPageContent::clear($key);
            // Warm the visitor cache; saving must invalidate it even before expiry.
            $this->get("/$slug")->assertOk();
            $this->actingAs($admin);
            $version = 0;
            foreach (PublicPageContent::defaults($key) as $section => $fields) {
                $this->get("/pmwayadmin/public-pages/$slug?section=$section")->assertInertia(fn (Assert $p) => $p->component('admin/PublicPageEditor')->where('section', $section));
                if ($section === 'banner') $fields['title'] = "Managed $slug title";
                if ($section === 'reader') $fields['contents'] = 'What this story covers';
                $this->put("/pmwayadmin/public-pages/$slug/$section", ['content' => $fields, 'version' => $version++])
                    ->assertRedirect()->assertSessionHasNoErrors();
            }
            Auth::logout();
        }
        $this->get('/newsroom')->assertInertia(fn (Assert $p) => $p->where('pageCopy.banner.title', 'Managed newsroom title')->where('issues.data.0.title', 'Editorial record'));
        $this->get('/newsroom/editorial-record')->assertInertia(fn (Assert $p) => $p->where('pageCopy.reader.contents', 'What this story covers')->where('issue.title', 'Editorial record'));
        $this->get('/insights')->assertInertia(fn (Assert $p) => $p->where('content.title', 'Managed insights title')->where('reports.data.0.title', 'Separate insight'));
        $this->get('/insights/separate-insight')->assertInertia(fn (Assert $p) => $p->where('readerCopy.contents', 'What this story covers')->where('pageTitle', 'Insights')->where('article.title', 'Separate insight'));
        config(['insights.enabled' => false]);
        $this->get('/insights')->assertRedirect('/newsroom');
    }

    public function test_page_art_is_optional_uploadable_and_does_not_require_changing_article_art(): void
    {
        $this->withoutVite();
        config(['newsletter.enabled' => true, 'insights.enabled' => true]);
        Storage::fake('public');
        $this->actingAs(User::factory()->create(['is_admin' => true, 'email_verified_at' => now(), 'status' => 'active', 'onboarding_step' => 3]));
        $url = $this->postJson('/pmwayadmin/homepage/images', ['image' => UploadedFile::fake()->image('section.png', 120, 80)])->assertOk()->json('url');
        foreach (['trends' => ['insights', 'content'], 'newsroom' => ['newsroom', 'pageCopy.banner']] as $key => [$slug, $prop]) {
            PublicPageContent::clear($key);
            $fields = PublicPageContent::defaults($key)['banner'];
            $fields['imageAlt'] = 'Page illustration';
            $fields['image'] = '/storage/homepage/missing-file.png';
            $this->put("/pmwayadmin/public-pages/$slug/banner", ['version' => 0, 'content' => $fields])->assertSessionHasErrors('content.image');
            $fields['image'] = $url;
            $this->put("/pmwayadmin/public-pages/$slug/banner", ['version' => 0, 'content' => $fields])->assertSessionHasNoErrors();
            $this->get("/$slug")->assertInertia(fn (Assert $p) => $p->where("$prop.image", $url)->where("$prop.imageAlt", 'Page illustration'));
            $fields['image'] = null;
            $this->put("/pmwayadmin/public-pages/$slug/banner", ['version' => 1, 'content' => $fields])->assertSessionHasNoErrors();
            $this->get("/$slug")->assertInertia(fn (Assert $p) => $p->where("$prop.image", null));
        }
    }
    public function test_each_editorial_media_slot_accepts_real_uploaded_raster_or_clear_without_mutating_dynamic_content(): void
    {
        $this->withoutVite();
        config(['newsletter.enabled' => true, 'insights.enabled' => true]);
        Storage::fake('public');
        $admin = User::factory()->create(['is_admin' => true, 'status' => 'active', 'onboarding_step' => 3, 'email_verified_at' => now()]);
        $this->actingAs($admin);
        $media = $this->postJson('/pmwayadmin/homepage/images', ['image' => UploadedFile::fake()->image('decoration.png', 96, 96)])->assertOk()->json('url');
        $recordCounts = [];
        foreach (['newsletter_issues', 'scenarios', 'trend_articles'] as $table) $recordCounts[$table] = DB::table($table)->count();
        $sections = [
            'newsroom' => ['editorial' => 'icon', 'listing' => 'emptyIcon', 'reader' => 'disclosureIcon'],
            'daily-challenge' => ['featured' => 'image', 'practice' => 'icon'],
            'insights' => ['reader' => 'takeawayIcon'],
        ];
        foreach ($sections as $slug => $map) {
            $page = $slug === 'insights' ? 'trends' : $slug;
            $revision = 0;
            foreach ($map as $section => $field) {
                $uri = "/pmwayadmin/public-pages/$slug/$section";
                $defaults = PublicPageContent::defaults($page)[$section];
                $payload = fn ($url) => ['version' => $revision, 'content' => array_replace($defaults, [$field => $url])];
                $this->put($uri, $payload('/storage/homepage/unavailable.png'))->assertSessionHasErrors("content.$field");
                $this->put($uri, $payload($media))->assertSessionHasNoErrors();
                $this->assertSame($media, PublicPageContent::load($page)[$section][$field]);
                ++$revision;
                $this->put($uri, ['version' => $revision++, 'content' => array_replace($defaults, [$field => null])])->assertSessionHasNoErrors();
                $this->assertNull(PublicPageContent::load($page)[$section][$field]);
            }
        }
        foreach ($recordCounts as $table => $count) $this->assertDatabaseCount($table, $count);
    }

}
