<?php

namespace Tests\Feature\Auth;

use App\Models\User;
use App\Support\ApplicationPath;
use App\Support\PageLanguage;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\Request;
use Inertia\Testing\AssertableInertia as Assert;
use Tests\TestCase;

/** Run in either root or /home mount. Public paths and internal route names remain stable. */
final class AdministratorPrefixTest extends TestCase
{
    use RefreshDatabase;

    public function test_all_administration_routes_use_only_the_new_external_namespace(): void
    {
        $mount = ApplicationPath::prefix();
        $base = $mount.'/pmwayadmin';
        $routes = app('router')->getRoutes();
        foreach ($routes as $route) {
            $uri = '/'.$route->uri();
            $this->assertDoesNotMatchRegularExpression('~^/(?:home/)?admin(?:/|$)~', $uri);
            if (str_starts_with((string) $route->getName(), 'admin.')) {
                $this->assertTrue($uri === $base || str_starts_with($uri, $base.'/'), $uri);
            }
        }

        foreach ([
            'admin.login' => '/login', 'admin.login.store' => '/login', 'admin.logout' => '/logout',
            'admin.dashboard' => '/dashboard', 'admin.newsletter.setup' => '/newsroom',
            'admin.newsletter.ai-setup' => '/newsroom/ai-setup',
        ] as $name => $suffix) {
            $this->assertSame($base.$suffix, route($name, [], false), $name);
        }
        $this->assertSame($mount.'/login', route('login', [], false));
        $this->assertSame('/webhooks/payments/bkash', route('webhooks.ai-payments', ['provider' => 'bkash'], false));
        $this->assertSame('/.well-known/passkey-endpoints', route('well-known.passkeys', [], false));
    }

    public function test_retired_http_paths_are_not_aliases_and_member_and_administrator_sign_in_remain_separate(): void
    {
        $this->withoutVite();
        $mount = ApplicationPath::prefix();
        $base = $mount.'/pmwayadmin';
        foreach (['/admin', '/admin/login', '/admin/newsletter', '/admin/ai/workspace/overview', '/pmwayadmin/newsletter'] as $retired) {
            $this->get($mount.$retired)->assertNotFound();
        }
        $this->post($mount.'/admin/login')->assertNotFound();
        $this->get($base.'/dashboard')->assertRedirect(route('admin.login'));
        $this->get($base.'/newsroom')->assertRedirect(route('admin.login'));
        $this->get($base.'/login')->assertOk()->assertInertia(fn (Assert $page) => $page->component('auth/admin-login'));
        $this->get($mount.'/login')->assertOk()->assertInertia(fn (Assert $page) => $page->component('auth/login'));

        $member = User::factory()->create(['is_admin' => false, 'onboarding_step' => 3]);
        $admin = User::factory()->create(['is_admin' => true, 'onboarding_step' => 3]);
        $this->post($base.'/login', ['email' => $member->email, 'password' => 'password'])->assertSessionHasErrors('email');
        $this->assertGuest();
        $this->post($mount.'/login', ['email' => $admin->email, 'password' => 'password'])->assertSessionHasErrors('email');
        $this->assertGuest();
        $this->post($base.'/login', ['email' => $admin->email, 'password' => 'password'])
            ->assertRedirect(route('admin.dashboard'));
        $this->assertAuthenticatedAs($admin);
        $this->get($base.'/dashboard')->assertOk();
        $this->post($base.'/logout')->assertRedirect(route('admin.login'));
        $this->assertGuest();
        $this->actingAs($member)->get($base.'/dashboard')->assertForbidden();
    }

    public function test_administrator_mfa_is_required_and_returns_to_the_administration_dashboard(): void
    {
        $admin = User::factory()->withTwoFactor()->create(['is_admin' => true, 'onboarding_step' => 3]);
        $this->post(route('admin.login.store'), ['email' => $admin->email, 'password' => 'password'])
            ->assertRedirect(route('two-factor.login'));
        $this->assertGuest();
        $this->assertEquals($admin->id, session('login.id'));
        $this->post(route('two-factor.login.store'), ['recovery_code' => 'recovery-code-1'])
            ->assertRedirect(route('admin.dashboard'));
        $this->assertAuthenticatedAs($admin);
        $this->assertNotContains('recovery-code-1', $admin->fresh()->recoveryCodes());
        $this->post(route('admin.logout'))->assertRedirect(route('admin.login'));
        $this->assertGuest();
    }

    public function test_rendered_admin_urls_keep_existing_logical_route_policies_and_stored_links(): void
    {
        $base = ApplicationPath::prefix().'/pmwayadmin';
        $this->assertSame($base.'/dashboard', ApplicationPath::url('/admin'));
        $this->assertSame('/admin', ApplicationPath::canonical($base.'/dashboard'));
        $this->assertSame($base.'/newsroom/ai-setup?tab=1#section', ApplicationPath::url('/admin/newsletter/ai-setup?tab=1#section'));
        $this->assertSame($base.'/newsroom/ai-setup', ApplicationPath::url($base.'/newsroom/ai-setup'));
        $this->assertSame('/admin/newsletter/ai-setup', ApplicationPath::canonical($base.'/newsroom/ai-setup'));
        $this->assertSame(rtrim(config('app.url'), '/').$base.'/newsroom/ai-setup?tab=1', ApplicationPath::notificationUrl('/home/admin/newsletter/ai-setup?tab=1'));
        $req = Request::create($base.'/login', 'GET', [], [PageLanguage::COOKIE => 'bn']);
        $this->assertTrue(ApplicationPath::matches($req, 'admin/*'));
        $this->assertSame('en', PageLanguage::current($req));
    }
}
