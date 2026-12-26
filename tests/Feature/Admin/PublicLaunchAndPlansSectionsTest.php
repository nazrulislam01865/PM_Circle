<?php

namespace Tests\Feature\Admin;

use App\Models\User;
use App\Models\AdminRole;
use App\Support\Admin\LaunchSettings;
use App\Support\Admin\PublicPageContent;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Storage;
use Inertia\Testing\AssertableInertia as Assert;
use Tests\TestCase;

final class PublicLaunchAndPlansSectionsTest extends TestCase
{
    use RefreshDatabase;

    public function test_launch_sections_are_editable_without_touching_countdown_or_signup_records(): void
    {
        Storage::fake('public');
        config(['launch.launch_at' => '2028-05-06T09:30:00+06:00']);
        $this->get(route('launch.index'))->assertOk()->assertSee('Your next waypoint');
        $this->put('/pmwayadmin/public-pages/launch-content/banner', ['content' => [], 'version' => 0])->assertRedirect();
        $this->actingAs(User::factory()->create(['is_admin' => true, 'onboarding_step' => 3, 'email_verified_at' => now()]));
        $this->get('/pmwayadmin/public-pages/launch-content')->assertInertia(fn (Assert $page) => $page
            ->component('admin/PublicPageEditor')->where('section', 'banner')->has('sectionKeys', 9));
        $title = 'A <bright> new launch';
        $banner = PublicPageContent::defaults('launch-content')['banner'];
        $this->put('/pmwayadmin/public-pages/launch-content/banner', ['version' => 0, 'content' => array_replace($banner, ['title' => $title])])->assertSessionHasNoErrors();
        $file = $this->postJson('/pmwayadmin/homepage/images', ['image' => UploadedFile::fake()->image('icon.png', 64, 64)])->assertOk()->json('url');
        $tile = PublicPageContent::defaults('launch-content')['challenge'];
        $this->put('/pmwayadmin/public-pages/launch-content/challenge', ['version' => 1, 'content' => array_replace($tile, ['iconImage' => $file])])->assertSessionHasNoErrors();
        $this->put('/pmwayadmin/public-pages/launch-content/challenge', ['version' => 2, 'content' => array_replace($tile, ['iconImage' => 'https://example.net/injected.png'])])->assertSessionHasErrors('content.iconImage');
        Auth::logout();
        $this->get(route('launch.index'))->assertOk()->assertSee($title)->assertDontSee('<bright>', false)
            ->assertSee($file)->assertSee('2028-05-06T09:30:00+06:00');
        $this->assertDatabaseMissing('home_page_contents', ['key' => LaunchSettings::KEY]);
        $this->assertDatabaseCount('launch_subscribers', 0);
    }

    public function test_public_section_roles_upload_without_power_to_change_homepage(): void
    {
        $this->withoutVite();
        Storage::fake('public');
        $guestFile = UploadedFile::fake()->image('guest.png', 64, 64);
        $this->postJson('/pmwayadmin/public-pages/media', ['image' => $guestFile])->assertUnauthorized();
        $viewer = AdminRole::create(['name' => 'Public view only', 'level' => 10, 'permissions' => ['public_pages.view']]);
        $editor = AdminRole::create(['name' => 'Public copy editor', 'level' => 20, 'permissions' => ['public_pages.view', 'public_pages.edit_all']]);
        $staff = fn ($role) => User::factory()->create(['is_admin'=>true,'status'=>'active','email_verified_at'=>now(),'onboarding_step'=>3,'admin_role_id'=>$role->id]);
        $this->actingAs($staff($viewer));
        $this->get('/pmwayadmin/public-pages/explore-menu')->assertOk();
        $this->postJson('/pmwayadmin/public-pages/media', ['image' => $guestFile])->assertForbidden();
        $this->actingAs($staff($editor));
        $this->postJson('/pmwayadmin/homepage/images', ['image' => $guestFile])->assertForbidden();
        $icon = $this->postJson('/pmwayadmin/public-pages/media', ['image' => UploadedFile::fake()->image('explore.png', 64, 64)])->assertOk()->json('url');
        Storage::disk('public')->assertExists('homepage/'.basename($icon));
        $this->postJson('/pmwayadmin/public-pages/media', ['image' => UploadedFile::fake()->createWithContent('shape.svg', '<svg xmlns="http://www.w3.org/2000/svg"/>')])->assertJsonValidationErrors('image');
    }

    public function test_public_plans_copy_uses_its_section_without_creating_a_payment(): void
    {
        $this->withoutVite();
        $this->actingAs(User::factory()->create(['is_admin' => true, 'onboarding_step' => 3, 'email_verified_at' => now()]));
        $section = PublicPageContent::defaults('compare-plans')['growth-banner'];
        $this->put('/pmwayadmin/public-pages/compare-plans/growth-banner', ['version' => 0, 'content' => array_replace($section, ['title' => 'Updated learning plans'])])->assertSessionHasNoErrors();
        Auth::logout();
        $this->get('/pricing?view=membership')->assertOk()->assertInertia(fn (Assert $page) => $page
            ->component('billing/GrowthMembership')->where('content.growth-banner.title', 'Updated learning plans')
            ->where('guest', true)->has('plans'));
    }
}
