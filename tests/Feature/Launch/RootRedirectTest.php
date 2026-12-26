<?php

namespace Tests\Feature\Launch;

use Illuminate\Foundation\Testing\RefreshDatabase;
use Inertia\Testing\AssertableInertia as Assert;
use Tests\TestCase;

final class RootRedirectTest extends TestCase
{
    use RefreshDatabase;

    public function test_only_the_mounted_root_is_muted_and_the_original_home_remains_available(): void
    {
        config(['launch.redirect_home' => true]);
        $this->withoutVite();

        if (! config('launch.enabled')) {
            // Unmounted sites still serve Home at / and keep their optional countdown preview.
            $this->get('/')->assertOk()->assertInertia(fn (Assert $page) => $page->component('public/Home'));
            $this->get('/coming-soon')->assertOk()->assertSee('Your next waypoint');

            return;
        }

        $redirect = $this->get('/')->assertStatus(302)->assertHeader('Location', '/home')
            ->assertDontSee('Your next waypoint');
        $this->assertStringContainsString('no-store', $redirect->headers->get('Cache-Control', ''));
        $this->head('/')->assertStatus(302)->assertHeader('Location', '/home')->assertContent('');
        $this->get('/?utm_source=launch')->assertHeader('Location', '/home?utm_source=launch');
        $this->get('/coming-soon')->assertRedirect('/'); // Existing public alias reaches the same muted entry.
        $this->get('/home')->assertOk()->assertHeader('X-Robots-Tag', 'noindex, nofollow')
            ->assertInertia(fn (Assert $page) => $page->component('public/Home'));
        $this->get('/home/pmwayadmin/dashboard')->assertRedirect(route('admin.login'));
        $this->get('/home/dashboard')->assertRedirect(route('login'));

        // Roll back just the landing-page presentation: authentication and other route names do not move.
        config(['launch.redirect_home' => false]);
        $this->get('/')->assertOk()->assertSee('Your next waypoint');
        $this->assertSame('/home/login', route('login', [], false));
        $this->assertSame('/home', route('home', [], false));
    }
}
