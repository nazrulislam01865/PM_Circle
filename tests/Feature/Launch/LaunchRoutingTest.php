<?php

namespace Tests\Feature\Launch;

use App\Http\Controllers\PublicSite\ComingSoonController;
use App\Http\Controllers\PublicSite\HomeController;
use App\Support\ApplicationPath;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\Request;
use Inertia\Testing\AssertableInertia as Assert;
use Tests\TestCase;

final class LaunchRoutingTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        if (! config('launch.enabled')) {
            $this->markTestSkipped('Run with phpunit.launch.xml to exercise the mounted application.');
        }
        $this->withoutVite();
    }

    public function test_every_application_route_is_mounted_without_exposing_legacy_browser_routes(): void
    {
        $routes = app('router')->getRoutes();
        $this->assertSame('/', route('launch.index', [], false));
        $this->assertSame('/home', route('home', [], false));
        $this->assertSame(ComingSoonController::class.'@index', $routes->getByName('launch.index')->getActionName());
        $this->assertSame(HomeController::class.'@index', $routes->getByName('home')->getActionName());
        foreach ($routes as $route) {
            $uri = $route->uri();
            $name = $route->getName() ?? '';
            if (str_starts_with($name, 'launch.') || $uri === 'up' || $uri === 'sitemap.xml' || $uri === '.well-known/passkey-endpoints'
                || $uri === 'broadcasting/auth' || str_starts_with($uri, 'storage/') || str_starts_with($uri, 'webhooks/payments/')) {
                continue;
            }
            $this->assertTrue($uri === 'home' || str_starts_with($uri, 'home/'), "Unprefixed application endpoint: {$uri}");
        }
        foreach (['/login', '/register', '/dashboard', '/community', '/learning', '/pm-trends', '/admin', '/events', '/pricing', '/contact'] as $old) {
            $this->get($old)->assertNotFound();
        }
    }

    public function test_existing_named_routes_and_machine_endpoints_resolve_correctly(): void
    {
        foreach ([
            'login' => '/home/login', 'register' => '/home/register',
            'dashboard' => '/home/dashboard', 'admin.login' => '/home/pmwayadmin/login',
            'admin.dashboard' => '/home/pmwayadmin/dashboard', 'admin.coming-soon.index' => '/home/pmwayadmin/coming-soon',
            'community.index' => '/home/community', 'learning.index' => '/home/learning',
            'pm-trends.index' => '/home/insights', 'events.index' => '/home/events',
            'pricing' => '/home/pricing', 'scenarios.index' => '/home/daily-challenge',
            'profile.edit' => '/home/settings/profile', 'passkey.login-options' => '/home/passkeys/login/options',
            'launch.subscribe' => '/coming-soon/subscribe', 'well-known.passkeys' => '/.well-known/passkey-endpoints',
        ] as $name => $path) {
            $this->assertSame($path, route($name, [], false), $name);
        }
        $this->assertSame('/webhooks/payments/bkash', route('webhooks.ai-payments', ['provider' => 'bkash'], false));
        $routes = app('router')->getRoutes();
        $this->assertSame('home', $routes->match(Request::create('/home/', 'GET'))->getName());
        $this->assertSame('login', $routes->match(Request::create('/home/login', 'GET'))->getName());
        $this->assertSame('admin.login.store', $routes->match(Request::create('/home/pmwayadmin/login', 'POST'))->getName());
        $this->assertSame('contact.submit', $routes->match(Request::create('/home/contact', 'POST'))->getName());
        $this->assertSame('launch.subscribe', $routes->match(Request::create('/coming-soon/subscribe', 'POST'))->getName());
    }

    public function test_root_isolated_preview_and_guest_navigation(): void
    {
        $this->get('/')->assertOk()->assertSee('Your next waypoint')
            ->assertDontSee('<nav', false)->assertDontSee('/home/login')->assertDontSee('build/assets/')
            ->assertHeader('X-Robots-Tag', 'noindex, nofollow');
        $this->get('/coming-soon')->assertRedirect('/');
        $this->get('/home')->assertOk()->assertHeader('X-Robots-Tag', 'noindex, nofollow')
            ->assertInertia(fn (Assert $page) => $page->component('public/Home'));
        $this->get('/home/login')->assertOk()->assertHeader('X-Robots-Tag', 'noindex, nofollow');
        $this->get('/home/pmwayadmin/dashboard')->assertRedirect(route('admin.login'));
        $this->get('/home/dashboard')->assertRedirect(route('login'));
        $this->get('/home/join/step/1')->assertRedirect('/home/register');
    }

    public function test_logical_path_matching_and_reversible_links(): void
    {
        $this->assertSame('/admin/login', ApplicationPath::canonical('/home/pmwayadmin/login'));
        $this->assertSame('/home/pmwayadmin/login', ApplicationPath::url('/admin/login'));
        $this->assertSame('/home/pmwayadmin/login', ApplicationPath::url('/home/admin/login'));
        $this->assertTrue(ApplicationPath::matches(Request::create('/home/pmwayadmin/login'), 'admin/*'));
        $this->assertTrue(ApplicationPath::matches(Request::create('/home/login'), 'login'));
        $this->assertFalse(ApplicationPath::matches(Request::create('/home/login'), 'admin/*'));
    }
}
