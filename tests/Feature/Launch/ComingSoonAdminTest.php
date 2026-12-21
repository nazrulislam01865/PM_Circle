<?php

namespace Tests\Feature\Launch;

use App\Models\LaunchSubscriber;
use App\Models\User;
use App\Support\Admin\LaunchSettings;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Inertia\Testing\AssertableInertia as Assert;
use Tests\TestCase;

final class ComingSoonAdminTest extends TestCase
{
    use RefreshDatabase;

    private function admin(): User
    {
        return User::factory()->create(['is_admin' => true, 'onboarding_step' => 3, 'email_verified_at' => now()]);
    }

    public function test_admin_can_change_launch_date_and_public_countdown_uses_same_instant(): void
    {
        $this->withoutVite();
        config(['launch.launch_at' => '2027-01-01T00:00:00+06:00']);
        $this->actingAs($this->admin())->get(route('admin.coming-soon.index'))->assertOk()->assertInertia(fn (Assert $page) => $page
            ->component('admin/ComingSoon')->where('launchAt', '2027-01-01T00:00')->where('timezone', 'Asia/Dhaka'));
        $this->put(route('admin.coming-soon.update'), ['launch_at' => '2027-02-15T09:30'])
            ->assertRedirect(route('admin.coming-soon.index'))->assertSessionHas('status');
        $this->assertDatabaseHas('home_page_contents', ['key' => LaunchSettings::KEY, 'revision' => 1]);
        $this->get(route('launch.index'))->assertOk()->assertSee('15 February 2027 · 9:30 AM (Dhaka)')->assertSee('PMwaypoint is coming on 15 February 2027.')->assertSee('2027-02-15T09:30:00+06:00');
        $this->get(route('admin.coming-soon.index'))->assertInertia(fn (Assert $page) => $page->where('launchAt', '2027-02-15T09:30'));
        $this->put(route('admin.coming-soon.update'), ['launch_at' => '2027-02-30T09:30'])->assertSessionHasErrors('launch_at');
        $this->get(route('launch.index'))->assertSee('2027-02-15T09:30:00+06:00');
    }

    public function test_only_administrators_can_view_requests_or_change_launch_date(): void
    {
        $this->get(route('admin.coming-soon.index'))->assertRedirect();
        $this->put(route('admin.coming-soon.update'), ['launch_at' => '2027-02-15T09:30'])->assertRedirect();
        $this->actingAs(User::factory()->create(['is_admin' => false, 'onboarding_step' => 3, 'email_verified_at' => now()]));
        $this->get(route('admin.coming-soon.index'))->assertForbidden();
        $this->put(route('admin.coming-soon.update'), ['launch_at' => '2027-02-15T09:30'])->assertForbidden();
        $this->assertDatabaseMissing('home_page_contents', ['key' => LaunchSettings::KEY]);
    }

    public function test_submitted_request_is_visible_to_admin_and_paginated_without_public_disclosure(): void
    {
        $this->withoutVite();
        $this->postJson(route('launch.subscribe'), ['name' => 'Launch Visitor', 'profession' => 'Engineer', 'email' => 'private@example.com'])->assertOk();
        $this->assertDatabaseHas('launch_subscribers', ['email' => 'private@example.com']);
        $this->get(route('launch.index'))->assertDontSee('private@example.com');
        for ($i = 0; $i < 25; $i++) {
            LaunchSubscriber::query()->create(['full_name' => 'Visitor '.$i, 'profession' => 'Engineer', 'email' => 'visitor'.$i.'@example.com']);
        }
        $this->actingAs($this->admin())->get(route('admin.coming-soon.index'))->assertOk()->assertInertia(fn (Assert $page) => $page
            ->has('subscribers.data', 25)->where('subscribers.total', 26));
        $this->get(route('admin.coming-soon.index', ['page' => 2]))->assertOk()->assertInertia(fn (Assert $page) => $page
            ->has('subscribers.data', 1)->where('subscribers.data.0.email', 'private@example.com'));
    }
}
