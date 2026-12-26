<?php

namespace Tests\Feature\Navigation;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Inertia\Testing\AssertableInertia as Assert;
use Tests\TestCase;

/** Run this same file with both phpunit.xml and phpunit.launch.xml. */
final class PublicChromeRoutingTest extends TestCase
{
    use RefreshDatabase;

    public function test_regular_public_content_reuses_existing_components_and_shared_controls(): void
    {
        $this->withoutVite();
        $root = config('launch.enabled') ? '/home' : '';
        $this->get($root ?: '/')->assertOk()->assertInertia(fn (Assert $p) => $p->component('public/Home'));
        foreach ([
            '/about' => 'public/About', '/pricing' => 'public/Pricing',
            '/search' => 'public/GrowthSearch', '/daily-challenge' => 'scenarios/Index',
            '/community' => 'community/Feed', '/privacy' => 'public/Privacy', '/terms' => 'public/Terms',
        ] as $path => $component) {
            $this->get($root.$path)->assertOk()->assertInertia(fn (Assert $p) => $p->component($component)
                ->where('auth.user', null)->has('siteFooter.columns')->has('pageVisibility'));
        }
        $this->get($root.'/help-center')->assertOk()->assertInertia(fn (Assert $p) => $p->component('public/Support')->has('topics')->missing('tickets'));
        $this->get($root.'/pricing?view=membership')->assertOk()->assertInertia(fn (Assert $p) => $p->component('billing/GrowthMembership')->where('guest', true));
    }

    public function test_private_and_auth_routes_are_not_converted_into_public_pages(): void
    {
        $this->withoutVite();
        $root = config('launch.enabled') ? '/home' : '';
        $this->get($root.'/login')->assertOk()->assertInertia(fn (Assert $p) => $p->component('auth/login'));
        $this->get($root.'/dashboard')->assertRedirect(route('login'));
        $this->get($root.'/pmwayadmin/dashboard')->assertRedirect(route('admin.login'));
        $this->get($root.'/help-center/guides')->assertRedirect(route('login'));
        $member = User::factory()->create(['onboarding_step' => 3, 'status' => 'active', 'email_verified_at' => now()]);
        $this->actingAs($member)->get($root ?: '/')->assertRedirect(route('dashboard'));
        $this->get($root.'/help-center/guides')->assertOk()->assertInertia(fn (Assert $p) => $p->component('support/HelpCentre')->missing('publicView'));
        $this->get($root.'/membership')->assertOk()->assertInertia(fn (Assert $p) => $p->component('billing/GrowthMembership')->has('plan'));
        $this->get($root.'/membership?view=membership')->assertOk()->assertInertia(fn (Assert $p) => $p->component('billing/GrowthMembership')->has('plan'));
    }
}
