<?php

namespace Tests\Feature\Admin;

use App\Models\User;
use App\Support\Admin\PublicPageContent;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Auth;
use Inertia\Testing\AssertableInertia as Assert;
use Tests\TestCase;

final class MemberDirectoryPublicPageContentTest extends TestCase
{
    use RefreshDatabase;

    public function test_member_directory_sections_are_admin_only_and_do_not_alter_profile_audiences(): void
    {
        $this->withoutVite();
        PublicPageContent::clear('member-directory');
        $public = User::factory()->create(['name' => 'Public Sample Member', 'onboarding_step' => 3]);
        $public->profile()->create(['visibility' => 'public', 'role' => 'Scheduler']);
        $private = User::factory()->create(['name' => 'Private Sample Member', 'onboarding_step' => 3]);
        $private->profile()->create(['visibility' => 'private', 'role' => 'Private Role']);
        $admin = User::factory()->create(['is_admin' => true, 'status' => 'active']);

        $this->get('/members')->assertOk()->assertInertia(fn (Assert $page) => $page
            ->where('content.banner.title', 'Members')->where('members.total', 1));
        $this->actingAs($public)->put('/pmwayadmin/public-pages/member-directory/banner', [
            'version' => 0,
            'content' => PublicPageContent::defaults('member-directory')['banner'],
        ])->assertForbidden();

        $expected = [];
        $version = 0;
        $this->actingAs($admin);
        foreach (PublicPageContent::defaults('member-directory') as $section => $fields) {
            $fields[array_key_first($fields)] = "Revised $section";
            $expected[$section] = $fields;
            $this->get("/pmwayadmin/public-pages/member-directory?section=$section")->assertOk()
                ->assertInertia(fn (Assert $page) => $page->where('section', $section));
            $this->put("/pmwayadmin/public-pages/member-directory/$section", ['version' => $version++, 'content' => $fields])
                ->assertRedirect()->assertSessionHasNoErrors();
        }
        Auth::logout();

        $this->get('/members')->assertOk()->assertInertia(fn (Assert $page) => $page
            ->where('content', $expected)->where('members.total', 1)->where('members.data.0.name', $public->name)
            ->where('filterOptions.roles', ['Scheduler']));
        $this->get('/members/'.$private->id)->assertNotFound()->assertInertia(fn (Assert $page) => $page
            ->component('members/Unavailable')->where('content.unavailable.title', 'Revised unavailable')
            ->missing('member')->missing('ownerPreviewHref'));
    }
}
