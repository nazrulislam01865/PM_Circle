<?php

namespace Tests\Feature\Admin;

use App\Models\User;
use App\Support\Admin\PageVisibility;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Auth;
use Inertia\Testing\AssertableInertia as Assert;
use Tests\TestCase;

final class PageVisibilityTest extends TestCase
{
    use RefreshDatabase;

    public function test_admin_can_hide_and_restore_a_page_for_every_role(): void
    {
        $this->withoutVite();
        PageVisibility::clearCache();
        $this->get('/pmwayadmin/page-visibility')->assertRedirect();
        $member = User::factory()->create(['is_admin' => false, 'status' => 'active', 'email_verified_at' => now(), 'onboarding_step' => 3]);
        $this->actingAs($member)->get('/pmwayadmin/page-visibility')->assertForbidden();
        $admin = User::factory()->create(['is_admin' => true, 'status' => 'active', 'email_verified_at' => now(), 'onboarding_step' => 3]);
        $this->actingAs($admin)->put('/pmwayadmin/page-visibility', ['version' => 0, 'settings' => ['explore-ai' => ['enabled' => false, 'reason' => 'This page is not ready. Please try again later.']]])->assertRedirect()->assertSessionHasNoErrors();
        $this->get('/explore-ai')->assertStatus(503)->assertInertia(fn (Assert $page) => $page->component('public/PageUnavailable')->where('reason', 'This page is not ready. Please try again later.'));
        $this->get('/pmwayadmin/page-visibility')->assertOk()->assertInertia(fn (Assert $page) => $page->where('pageVisibility', []));
        Auth::logout();
        $this->get('/explore-ai?ref=old')->assertStatus(503)->assertInertia(fn (Assert $page) => $page->component('public/PageUnavailable')->where('reason', 'This page is not ready. Please try again later.'));
        $this->getJson('/explore-ai')->assertStatus(503)->assertJsonPath('code', 'page_unavailable');
        $this->get('/ai-resume-assistant')->assertOk();
        $this->actingAs($member)->get('/explore-ai')->assertStatus(503);
        $this->actingAs($admin)->put('/pmwayadmin/page-visibility', ['version' => 0, 'settings' => ['explore-ai' => ['enabled' => true]]])->assertSessionHasErrors('version');
        $this->put('/pmwayadmin/page-visibility', ['version' => 1, 'settings' => ['explore-ai' => ['enabled' => true]]])->assertSessionHasNoErrors();
        $this->get('/explore-ai')->assertOk();
        Auth::logout();
        $this->get('/explore-ai')->assertOk();
    }

    public function test_hidden_events_are_unavailable_on_public_site_but_manageable_in_admin(): void
    {
        $this->withoutVite();
        PageVisibility::clearCache();
        $admin = User::factory()->create(['is_admin' => true, 'status' => 'active', 'email_verified_at' => now(), 'onboarding_step' => 3]);
        $member = User::factory()->create(['is_admin' => false, 'status' => 'active', 'email_verified_at' => now(), 'onboarding_step' => 3]);
        $reason = 'Events are temporarily unavailable.';

        $this->actingAs($admin)->get('/events')->assertOk();
        $this->put('/pmwayadmin/page-visibility', ['version' => 0, 'settings' => [
            'events' => ['enabled' => false, 'reason' => $reason],
            'event-details' => ['enabled' => true],
            'event-create' => ['enabled' => true],
            'event-registrants' => ['enabled' => true],
        ]])->assertRedirect()->assertSessionHasNoErrors();

        // Admin public browsing receives the same navigation rules as guests and members.
        $this->get('/')->assertOk()->assertInertia(fn (Assert $page) => $page
            ->component('public/Home')->where('events', [])->where('pageVisibility.0.key', 'events'));
        $this->get('/pmwayadmin/events')->assertOk()->assertInertia(fn (Assert $page) => $page
            ->component('admin/Events')->where('pageVisibility', []));
        $this->get('/pmwayadmin/events/create')->assertOk();
        $this->get('/pmwayadmin/page-visibility')->assertOk();

        foreach ([$admin, $member, null] as $viewer) {
            if ($viewer) {
                $this->actingAs($viewer);
            } else {
                Auth::logout();
            }
            foreach (['/events', '/events?search=workshop', '/events/example-event'] as $path) {
                $this->get($path)->assertStatus(503)->assertHeader('X-Robots-Tag', 'noindex')
                    ->assertInertia(fn (Assert $page) => $page->component('public/PageUnavailable')->where('reason', $reason));
            }
            foreach (['/events/example-event/register', '/events/example-event/comments'] as $path) {
                $this->postJson($path)->assertStatus(503)->assertJsonPath('code', 'page_unavailable');
            }
            $this->getJson('/events')->assertStatus(503)->assertJsonPath('message', $reason);
        }

        $this->actingAs($member)->get('/events/create')->assertStatus(503);
        $this->get('/events/host/123/registrants')->assertStatus(503);
        $this->get('/events/host/123/registrants/download')->assertStatus(503);
        $this->postJson('/events')->assertStatus(503)->assertJsonPath('code', 'page_unavailable');

        $this->actingAs($admin)->put('/pmwayadmin/page-visibility', ['version' => 1, 'settings' => [
            'events' => ['enabled' => true],
        ]])->assertRedirect()->assertSessionHasNoErrors();
        $this->get('/events')->assertOk()->assertInertia(fn (Assert $page) => $page
            ->component('events/Index')->where('pageVisibility', []));
        Auth::logout();
        $this->get('/events')->assertOk();
    }
}
