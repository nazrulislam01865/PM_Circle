<?php

namespace Tests\Feature\Auth;

use App\Models\User;
use App\Support\ApplicationPath;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

/** Run under both phpunit.xml and phpunit.launch.xml. */
final class LogoutRoutingTest extends TestCase
{
    use RefreshDatabase;

    public function test_member_logout_uses_the_current_mount_and_invalidates_the_session(): void
    {
        $member = User::factory()->create(['is_admin' => false, 'onboarding_step' => 3]);
        $this->assertSame(ApplicationPath::url('/logout'), route('logout', [], false));
        $this->assertSame(['POST'], app('router')->getRoutes()->getByName('logout')->methods());

        $this->actingAs($member)->withSession(['logout_regression_marker' => true]);
        $this->post(route('logout'))->assertRedirect(route('home'))->assertSessionMissing('logout_regression_marker');
        $this->assertGuest('web');
        $this->get(route('dashboard'))->assertRedirect(route('login'));
    }

    public function test_admin_logout_keeps_the_role_specific_redirect(): void
    {
        $admin = User::factory()->create(['is_admin' => true, 'onboarding_step' => 3]);
        $this->assertSame(ApplicationPath::url('/admin/logout'), route('admin.logout', [], false));
        $this->assertSame(['POST'], app('router')->getRoutes()->getByName('admin.logout')->methods());

        $this->actingAs($admin)->withSession(['logout_regression_marker' => true]);
        $this->post(route('admin.logout'))->assertRedirect(route('admin.login'))->assertSessionMissing('logout_regression_marker');
        $this->assertGuest('web');
    }
}
