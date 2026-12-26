<?php

namespace Tests\Feature\Admin;

use App\Models\User;
use App\Support\Admin\PublicPageContent;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use App\Support\Admin\AiPublicImage;
use Inertia\Testing\AssertableInertia as Assert;
use Tests\TestCase;

final class AiPublicPageContentTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->withoutVite();
        PublicPageContent::clear('explore-ai');
        PublicPageContent::clear('ai-resume-assistant');
    }

    private function admin(): User
    {
        return User::factory()->create(['is_admin' => true, 'status' => 'active', 'email_verified_at' => now(), 'onboarding_step' => 3]);
    }

    public function test_all_sections_can_be_saved_and_read_through_the_public_routes(): void
    {
        $this->actingAs($this->admin());
        foreach (['explore-ai' => 'ExploreAi', 'ai-resume-assistant' => 'AiResumeAssistant'] as $slug => $component) {
            $version = 0;
            foreach (PublicPageContent::defaults($slug) as $section => $content) {
                if ($slug === 'explore-ai' && $section === 'stats') {
                    // No statistics section is rendered. Keep historical settings but do not expose an inert editor.
                    $this->get("/pmwayadmin/public-pages/$slug?section=$section")->assertNotFound();
                    $this->put("/pmwayadmin/public-pages/$slug/$section", ['version'=>$version,'content'=>$content])->assertNotFound();
                    continue;
                }
                $this->get("/pmwayadmin/public-pages/$slug?section=$section")->assertInertia(fn (Assert $page) => $page->component('admin/PublicPageEditor')->where('section', $section));
                $this->put("/pmwayadmin/public-pages/$slug/$section", ['version' => $version++, 'content' => $content])->assertRedirect()->assertSessionHasNoErrors();
            }
            $this->get('/'.$slug)->assertInertia(fn (Assert $page) => $page->component('public/'.$component)->has('content', count(PublicPageContent::defaults($slug))));
        }
    }

    public function test_edits_invalidate_cache_preserve_other_sections_and_reject_stale_revisions(): void
    {
        $this->get('/explore-ai')->assertOk();
        $this->actingAs($this->admin());
        $banner = PublicPageContent::defaults('explore-ai')['banner'];
        $banner['title'] = 'New heading';
        $this->put('/pmwayadmin/public-pages/explore-ai/banner', ['version' => 0, 'content' => $banner])->assertSessionHasNoErrors();
        $this->get('/explore-ai')->assertInertia(fn (Assert $page) => $page->where('content.banner.title', 'New heading')->has('content.features.featureCards', 7));
        $features = PublicPageContent::defaults('explore-ai')['features'];
        $features['featureCards'] = [];
        $this->put('/pmwayadmin/public-pages/explore-ai/features', ['version' => 1, 'content' => $features])->assertSessionHasNoErrors();
        $this->get('/explore-ai')->assertInertia(fn (Assert $page) => $page->where('content.banner.title', 'New heading')->has('content.features.featureCards', 0));
        $this->put('/pmwayadmin/public-pages/explore-ai/banner', ['version' => 0, 'content' => $banner])->assertSessionHasErrors('version');
    }

    public function test_unsafe_links_duplicate_anchors_invalid_images_and_unauthorized_writes_are_rejected(): void
    {
        $this->get('/pmwayadmin/public-pages/explore-ai')->assertRedirect();
        $member = User::factory()->create(['is_admin' => false, 'status' => 'active', 'email_verified_at' => now(), 'onboarding_step' => 3]);
        $this->actingAs($member)->get('/pmwayadmin/public-pages/ai-resume-assistant')->assertForbidden();
        $this->actingAs($this->admin());
        $banner = PublicPageContent::defaults('explore-ai')['banner'];
        $banner['primaryHref'] = 'javascript:alert(1)';
        $banner['image'] = 'https://evil.example/tracker.png';
        $this->put('/pmwayadmin/public-pages/explore-ai/banner', ['version' => 0, 'content' => $banner])->assertSessionHasErrors(['content.primaryHref', 'content.image']);
        $features = PublicPageContent::defaults('explore-ai')['features'];
        $features['featureCards'][1]['id'] = $features['featureCards'][0]['id'];
        $this->put('/pmwayadmin/public-pages/explore-ai/features', ['version' => 0, 'content' => $features])->assertSessionHasErrors('content.featureCards.1.id');
        $this->assertDatabaseMissing('home_page_contents', ['key' => PublicPageContent::key('explore-ai')]);
    }
    public function test_ai_page_uploads_enforce_exact_ratios_and_section_save_cannot_bypass_them(): void
    {
        Storage::fake('public');
        $this->actingAs($this->admin());
        foreach (AiPublicImage::formats() as $slot => $format) {
            $width = $format['ratioWidth'] * 4;
            $height = $format['ratioHeight'] * 4;
            $this->postJson('/pmwayadmin/homepage/images', ['image_slot' => $slot, 'image' => UploadedFile::fake()->image('valid.png', $width, $height)])->assertOk();
            $this->postJson('/pmwayadmin/homepage/images', ['image_slot' => $slot, 'image' => UploadedFile::fake()->image('invalid.png', $width + 1, $height)])->assertUnprocessable()->assertJsonValidationErrors('image');
        }
        // Other page uploads remain flexible, but cannot bypass a public AI section's ratio.
        $url = $this->postJson('/pmwayadmin/homepage/images', ['image' => UploadedFile::fake()->image('square.png', 80, 80)])->assertOk()->json('url');
        $banner = PublicPageContent::defaults('explore-ai')['banner'];
        $banner['image'] = $url;
        $this->put('/pmwayadmin/public-pages/explore-ai/banner', ['version' => 0, 'content' => $banner])->assertSessionHasErrors('content.image');
        $this->assertDatabaseMissing('home_page_contents', ['key' => PublicPageContent::key('explore-ai')]);
        $banner['image'] = $this->postJson('/pmwayadmin/homepage/images', ['image_slot' => 'explore-hero', 'image' => UploadedFile::fake()->image('hero.png', 100, 80)])->assertOk()->json('url');
        $this->put('/pmwayadmin/public-pages/explore-ai/banner', ['version' => 0, 'content' => $banner])->assertSessionHasNoErrors();
    }
}
