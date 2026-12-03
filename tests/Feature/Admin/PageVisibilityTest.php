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

    public function test_admin_can_hide_preview_and_restore_a_page(): void
    {
        $this->withoutVite();
        PageVisibility::clearCache();
        $this->get('/admin/page-visibility')->assertRedirect();
        $member = User::factory()->create(['is_admin' => false, 'status' => 'active', 'email_verified_at' => now(), 'onboarding_step' => 3]);
        $this->actingAs($member)->get('/admin/page-visibility')->assertForbidden();
        $admin = User::factory()->create(['is_admin' => true, 'status' => 'active', 'email_verified_at' => now(), 'onboarding_step' => 3]);
        $this->actingAs($admin)->put('/admin/page-visibility', ['version' => 0, 'settings' => ['explore-ai' => ['enabled' => false, 'reason' => 'This page is not ready. Please try again later.']]])->assertRedirect()->assertSessionHasNoErrors();
        $this->get('/explore-ai')->assertOk();
        Auth::logout();
        $this->get('/explore-ai?ref=old')->assertStatus(503)->assertInertia(fn (Assert $page) => $page->component('public/PageUnavailable')->where('reason', 'This page is not ready. Please try again later.'));
        $this->getJson('/explore-ai')->assertStatus(503)->assertJsonPath('code', 'page_unavailable');
        $this->get('/ai-resume-assistant')->assertOk();
        $this->actingAs($member)->get('/explore-ai')->assertStatus(503);
        $this->actingAs($admin)->put('/admin/page-visibility', ['version' => 0, 'settings' => ['explore-ai' => ['enabled' => true]]])->assertSessionHasErrors('version');
        $this->put('/admin/page-visibility', ['version' => 1, 'settings' => ['explore-ai' => ['enabled' => true]]])->assertSessionHasNoErrors();
        Auth::logout();
        $this->get('/explore-ai')->assertOk();
    }
}
