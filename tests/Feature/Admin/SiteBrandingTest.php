<?php

namespace Tests\Feature\Admin;

use App\Models\User;
use App\Models\HomePageContent;
use App\Support\Admin\SiteBranding;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Inertia\Testing\AssertableInertia as Assert;
use Tests\TestCase;

final class SiteBrandingTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->withoutVite();
        SiteBranding::clearCache();
        Storage::fake('public');
    }

    private function admin(): User
    {
        return User::factory()->create(['is_admin' => true, 'onboarding_step' => 3, 'email_verified_at' => now()]);
    }

    private function png(string $filename): UploadedFile
    {
        return UploadedFile::fake()->createWithContent($filename, file_get_contents(public_path('images/branding/pmwaypoint.png')));
    }

    public function test_only_admin_can_manage_branding(): void
    {
        $this->get('/admin/branding')->assertRedirect();
        $this->actingAs(User::factory()->create(['is_admin' => false, 'onboarding_step' => 3, 'email_verified_at' => now()]))
            ->post('/admin/branding', ['revision' => 0, 'logo_mode' => 'symbol'])->assertForbidden();
    }

    public function test_assets_are_saved_shared_and_reset_independently(): void
    {
        $this->actingAs($this->admin())->get('/admin/branding')->assertOk()->assertInertia(fn (Assert $page) => $page
            ->component('admin/SiteBranding')->where('identity.name', 'PMwaypoint')->where('branding.revision', 0));
        $this->post('/admin/branding', ['revision' => 0, 'logo_mode' => 'symbol', 'logo' => $this->png('logo.png'), 'favicon' => $this->png('icon.png')])->assertRedirect('/admin/branding');
        $saved = SiteBranding::load();
        $this->assertTrue($saved['custom_logo']);
        $this->assertSame('wordmark', $saved['logo_mode']);
        $this->assertTrue($saved['custom_favicon']);
        Storage::disk('public')->assertExists(substr($saved['logo_url'], strlen('/storage/')));
        $this->get('/admin/branding')->assertInertia(fn (Assert $page) => $page->where('branding.logo_url', $saved['logo_url'])->where('branding.favicon_url', $saved['favicon_url']));
        $this->post('/admin/branding', ['revision' => 0, 'logo_mode' => 'symbol'])->assertSessionHasErrors('revision');
        $this->post('/admin/branding', ['revision' => 1, 'logo_mode' => 'symbol', 'reset_favicon' => true])->assertRedirect('/admin/branding');
        $this->assertSame($saved['logo_url'], SiteBranding::load()['logo_url']);
        $this->assertFalse(SiteBranding::load()['custom_favicon']);
    }

    public function test_footer_logo_is_independent_and_reset_restores_website_identity(): void
    {
        $this->actingAs($this->admin())->post('/admin/branding', [
            'revision' => 0, 'logo' => $this->png('header.png'), 'favicon' => $this->png('icon.png'),
        ])->assertRedirect('/admin/branding');
        $original = SiteBranding::load();
        $this->assertSame('', $original['footer_logo_url']);
        $this->assertFalse($original['custom_footer_logo']);

        $this->post('/admin/branding', ['revision' => 1, 'footer_logo' => $this->png('footer.png')])
            ->assertRedirect('/admin/branding');
        $saved = SiteBranding::load();
        $this->assertTrue($saved['custom_footer_logo']);
        $this->assertNotSame($original['logo_url'], $saved['footer_logo_url']);
        $this->assertSame($original['logo_url'], $saved['logo_url']);
        $this->assertSame($original['favicon_url'], $saved['favicon_url']);
        Storage::disk('public')->assertExists(substr($saved['footer_logo_url'], strlen('/storage/')));
        $this->get('/admin/branding')->assertInertia(fn (Assert $page) => $page
            ->where('identity.footer_logo_url', $saved['footer_logo_url'])
            ->where('branding.footer_logo_url', $saved['footer_logo_url']));

        $this->post('/admin/branding', ['revision' => 1, 'reset_footer_logo' => true])
            ->assertSessionHasErrors('revision');
        $this->assertSame($saved['footer_logo_url'], SiteBranding::load()['footer_logo_url']);
        $this->post('/admin/branding', ['revision' => 2, 'reset_footer_logo' => true])
            ->assertRedirect('/admin/branding');
        $reset = SiteBranding::load();
        $this->assertFalse($reset['custom_footer_logo']);
        $this->assertSame('', $reset['footer_logo_url']);
        $this->assertSame($original['logo_url'], $reset['logo_url']);
        $this->assertSame($original['favicon_url'], $reset['favicon_url']);
        Storage::disk('public')->assertExists(substr($saved['footer_logo_url'], strlen('/storage/')));
    }

    public function test_footer_logo_rejects_unsafe_files_and_conflicting_reset(): void
    {
        $this->actingAs($this->admin())->post('/admin/branding', [
            'revision' => 0, 'footer_logo' => UploadedFile::fake()->createWithContent('unsafe.svg', '<svg/>'),
        ])->assertSessionHasErrors('footer_logo');
        $this->post('/admin/branding', [
            'revision' => 0, 'footer_logo' => $this->png('footer.png'), 'reset_footer_logo' => true,
        ])->assertSessionHasErrors('footer_logo');
        $this->assertSame(0, SiteBranding::load()['revision']);
        $this->actingAs(User::factory()->create(['is_admin' => false, 'onboarding_step' => 3, 'email_verified_at' => now()]))
            ->post('/admin/branding', ['revision' => 0, 'footer_logo' => $this->png('footer.png')])->assertForbidden();
    }

    public function test_existing_upload_previously_marked_as_symbol_is_rendered_as_wordmark(): void
    {
        HomePageContent::query()->create([
            'key' => SiteBranding::KEY,
            'content' => ['logo_path' => 'branding/old-wordmark.png', 'logo_mode' => 'symbol'],
        ]);
        SiteBranding::clearCache();
        $this->actingAs($this->admin())->get('/admin/branding')->assertOk()->assertInertia(fn (Assert $page) => $page
            ->where('branding.custom_logo', true)->where('branding.logo_mode', 'wordmark')
            ->where('branding.logo_url', '/storage/branding/old-wordmark.png'));
    }

    public function test_active_content_and_invalid_favicon_are_rejected(): void
    {
        $this->actingAs($this->admin())->post('/admin/branding', [
            'revision' => 0, 'logo_mode' => 'symbol',
            'logo' => UploadedFile::fake()->createWithContent('unsafe.svg', '<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>'),
            'favicon' => UploadedFile::fake()->createWithContent('bad.png', 'not an image'),
        ])->assertSessionHasErrors(['logo', 'favicon']);
        $this->assertSame(0, SiteBranding::load()['revision']);
    }
}
