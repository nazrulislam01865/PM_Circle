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
        $this->get('/pmwayadmin/branding')->assertRedirect();
        $this->actingAs(User::factory()->create(['is_admin' => false, 'onboarding_step' => 3, 'email_verified_at' => now()]))
            ->post('/pmwayadmin/branding', ['revision' => 0, 'logo_mode' => 'symbol'])->assertForbidden();
    }

    public function test_assets_are_saved_shared_and_reset_independently(): void
    {
        $this->actingAs($this->admin())->get('/pmwayadmin/branding')->assertOk()->assertInertia(fn (Assert $page) => $page
            ->component('admin/SiteBranding')->where('identity.name', 'PMwaypoint')->where('branding.revision', 0));
        $this->post('/pmwayadmin/branding', ['revision' => 0, 'logo_mode' => 'symbol', 'logo' => $this->png('logo.png'), 'favicon' => $this->png('icon.png')])->assertRedirect('/pmwayadmin/branding');
        $saved = SiteBranding::load();
        $this->assertTrue($saved['custom_logo']);
        $this->assertSame('wordmark', $saved['logo_mode']);
        $this->assertTrue($saved['custom_favicon']);
        Storage::disk('public')->assertExists(substr($saved['logo_url'], strlen('/storage/')));
        $this->get('/pmwayadmin/branding')->assertInertia(fn (Assert $page) => $page->where('branding.logo_url', $saved['logo_url'])->where('branding.favicon_url', $saved['favicon_url']));
        $this->post('/pmwayadmin/branding', ['revision' => 0, 'logo_mode' => 'symbol'])->assertSessionHasErrors('revision');
        $this->post('/pmwayadmin/branding', ['revision' => 1, 'logo_mode' => 'symbol', 'reset_favicon' => true])->assertRedirect('/pmwayadmin/branding');
        $this->assertSame($saved['logo_url'], SiteBranding::load()['logo_url']);
        $this->assertFalse(SiteBranding::load()['custom_favicon']);
    }

    public function test_footer_logo_is_independent_and_reset_restores_website_identity(): void
    {
        $this->actingAs($this->admin())->post('/pmwayadmin/branding', [
            'revision' => 0, 'logo' => $this->png('header.png'), 'favicon' => $this->png('icon.png'),
        ])->assertRedirect('/pmwayadmin/branding');
        $original = SiteBranding::load();
        $this->assertSame('', $original['footer_logo_url']);
        $this->assertFalse($original['custom_footer_logo']);

        $this->post('/pmwayadmin/branding', ['revision' => 1, 'footer_logo' => $this->png('footer.png')])
            ->assertRedirect('/pmwayadmin/branding');
        $saved = SiteBranding::load();
        $this->assertTrue($saved['custom_footer_logo']);
        $this->assertNotSame($original['logo_url'], $saved['footer_logo_url']);
        $this->assertSame($original['logo_url'], $saved['logo_url']);
        $this->assertSame($original['favicon_url'], $saved['favicon_url']);
        Storage::disk('public')->assertExists(substr($saved['footer_logo_url'], strlen('/storage/')));
        $this->get('/pmwayadmin/branding')->assertInertia(fn (Assert $page) => $page
            ->where('identity.footer_logo_url', $saved['footer_logo_url'])
            ->where('branding.footer_logo_url', $saved['footer_logo_url']));

        $this->post('/pmwayadmin/branding', ['revision' => 1, 'reset_footer_logo' => true])
            ->assertSessionHasErrors('revision');
        $this->assertSame($saved['footer_logo_url'], SiteBranding::load()['footer_logo_url']);
        $this->post('/pmwayadmin/branding', ['revision' => 2, 'reset_footer_logo' => true])
            ->assertRedirect('/pmwayadmin/branding');
        $reset = SiteBranding::load();
        $this->assertFalse($reset['custom_footer_logo']);
        $this->assertSame('', $reset['footer_logo_url']);
        $this->assertSame($original['logo_url'], $reset['logo_url']);
        $this->assertSame($original['favicon_url'], $reset['favicon_url']);
        Storage::disk('public')->assertExists(substr($saved['footer_logo_url'], strlen('/storage/')));
    }

    public function test_footer_logo_rejects_unsafe_files_and_conflicting_reset(): void
    {
        $this->actingAs($this->admin())->post('/pmwayadmin/branding', [
            'revision' => 0, 'footer_logo' => UploadedFile::fake()->createWithContent('unsafe.svg', 'not an image'),
        ])->assertSessionHasErrors('footer_logo');
        $this->post('/pmwayadmin/branding', [
            'revision' => 0, 'footer_logo' => $this->png('footer.png'), 'reset_footer_logo' => true,
        ])->assertSessionHasErrors('footer_logo');
        $this->assertSame(0, SiteBranding::load()['revision']);
        $this->actingAs(User::factory()->create(['is_admin' => false, 'onboarding_step' => 3, 'email_verified_at' => now()]))
            ->post('/pmwayadmin/branding', ['revision' => 0, 'footer_logo' => $this->png('footer.png')])->assertForbidden();
    }

    public function test_login_and_signup_artwork_are_independent_and_publicly_available(): void
    {
        $this->actingAs($this->admin())->post('/pmwayadmin/branding', [
            'revision' => 0, 'login_artwork' => $this->png('login.png'), 'signup_artwork' => $this->png('signup.png'),
        ])->assertRedirect('/pmwayadmin/branding');
        $saved = SiteBranding::load();
        $this->assertNotSame($saved['login_artwork_url'], $saved['signup_artwork_url']);
        foreach (['login_artwork_url', 'signup_artwork_url'] as $key) {
            $this->assertStringStartsWith('/storage/branding/', $saved[$key]);
            Storage::disk('public')->assertExists(substr($saved[$key], strlen('/storage/')));
        }
        $this->post('/pmwayadmin/branding', ['revision' => 1, 'login_artwork' => $this->png('replacement.png')])
            ->assertRedirect('/pmwayadmin/branding');
        $replaced = SiteBranding::load();
        $this->assertNotSame($saved['login_artwork_url'], $replaced['login_artwork_url']);
        $this->assertSame($saved['signup_artwork_url'], $replaced['signup_artwork_url']);
        $this->post('/pmwayadmin/branding', ['revision' => 1, 'reset_login_artwork' => true])->assertSessionHasErrors('revision');
        $this->assertSame($replaced['login_artwork_url'], SiteBranding::load()['login_artwork_url']);
        $this->post('/pmwayadmin/branding', ['revision' => 2, 'reset_signup_artwork' => true])->assertRedirect('/pmwayadmin/branding');
        $this->post('/pmwayadmin/logout');
        foreach (['/login', '/register'] as $path) {
            $this->get($path)->assertOk()->assertInertia(fn (Assert $page) => $page
                ->where('branding.login_artwork_url', $replaced['login_artwork_url'])->where('branding.signup_artwork_url', ''));
        }
        $this->assertFalse(SiteBranding::load()['custom_logo']);
    }

    public function test_artwork_permissions_and_validation_reject_before_publishing(): void
    {
        $this->post('/pmwayadmin/branding', ['revision' => 0, 'login_artwork' => $this->png('login.png')])->assertRedirect();
        $readerRole = \App\Models\AdminRole::create(['name' => 'Branding viewer', 'permissions' => ['branding.view'], 'level' => 3]);
        $viewer = $this->admin();
        $viewer->forceFill(['admin_role_id' => $readerRole->id])->save();
        $this->actingAs($viewer)->get('/pmwayadmin/branding')->assertOk();
        $this->post('/pmwayadmin/branding', ['revision' => 0, 'login_artwork' => $this->png('login.png')])->assertForbidden();
        $this->actingAs($this->admin())->post('/pmwayadmin/branding', [
            'revision' => 0, 'login_artwork' => UploadedFile::fake()->createWithContent('image.png', 'not image data'),
            'signup_artwork' => $this->png('signup.png'), 'reset_signup_artwork' => true,
        ])->assertSessionHasErrors(['login_artwork', 'signup_artwork']);
        $this->post('/pmwayadmin/branding', [
            'revision' => 0, 'signup_artwork' => UploadedFile::fake()->createWithContent('art.svg', '<svg/>'),
        ])->assertSessionHasErrors('signup_artwork');
        $this->assertSame(0, SiteBranding::load()['revision']);
        $this->assertSame([], Storage::disk('public')->allFiles('branding'));
    }

    public function test_external_or_unexpected_values_never_become_an_artwork_url(): void
    {
        HomePageContent::query()->create(['key' => SiteBranding::KEY, 'content' => [
            'login_artwork_path' => 'https://example.invalid/image.png',
            'signup_artwork_path' => 'branding/../other.png',
        ]]);
        SiteBranding::clearCache();
        $this->assertSame('', SiteBranding::load()['login_artwork_url']);
        $this->assertSame('', SiteBranding::load()['signup_artwork_url']);
    }

    public function test_existing_upload_previously_marked_as_symbol_is_rendered_as_wordmark(): void
    {
        HomePageContent::query()->create([
            'key' => SiteBranding::KEY,
            'content' => ['logo_path' => 'branding/old-wordmark.png', 'logo_mode' => 'symbol'],
        ]);
        SiteBranding::clearCache();
        $this->actingAs($this->admin())->get('/pmwayadmin/branding')->assertOk()->assertInertia(fn (Assert $page) => $page
            ->where('branding.custom_logo', true)->where('branding.logo_mode', 'wordmark')
            ->where('branding.logo_url', '/storage/branding/old-wordmark.png'));
    }

    public function test_invalid_favicon_is_rejected(): void
    {
        $this->actingAs($this->admin())->post('/pmwayadmin/branding', [
            'revision' => 0, 'logo_mode' => 'symbol',
            'favicon' => UploadedFile::fake()->createWithContent('bad.png', 'not an image'),
        ])->assertSessionHasErrors('favicon');
        $this->assertSame(0, SiteBranding::load()['revision']);
        $this->assertSame([], Storage::disk('public')->allFiles('branding'));
    }

    public function test_svg_logo_is_accepted_and_stored_sanitized(): void
    {
        $scripted = '<svg xmlns="http://www.w3.org/2000/svg" width="120" height="40"><script>alert(1)</script><rect width="10" height="10" onload="alert(2)"/></svg>';
        $this->actingAs($this->admin())->post('/pmwayadmin/branding', [
            'revision' => 0, 'logo_mode' => 'symbol',
            'logo' => UploadedFile::fake()->createWithContent('logo.svg', $scripted),
        ])->assertRedirect('/pmwayadmin/branding');

        $saved = SiteBranding::load();
        $this->assertTrue($saved['custom_logo']);
        $this->assertStringEndsWith('.svg', $saved['logo_url']);

        $path = substr($saved['logo_url'], strlen('/storage/'));
        Storage::disk('public')->assertExists($path);
        $stored = Storage::disk('public')->get($path);
        // Scripts and event handlers must be stripped before an SVG is served site-wide.
        $this->assertStringContainsString('<svg', $stored);
        $this->assertStringNotContainsStringIgnoringCase('<script', $stored);
        $this->assertStringNotContainsStringIgnoringCase('onload', $stored);
    }
}
