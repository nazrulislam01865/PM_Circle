<?php

namespace Tests\Feature\Admin;

use App\Models\User;
use App\Support\Admin\PublicPageContent;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Auth;
use Inertia\Testing\AssertableInertia as Assert;
use Tests\TestCase;

final class DiscoverPmSectionsTest extends TestCase
{
    use RefreshDatabase;

    public function test_discover_presentation_can_be_maintained_by_the_admin_without_receiving_private_progress(): void
    {
        $this->withoutVite();
        PublicPageContent::clear('discover-pm-public');
        $this->get('/discover-pm')->assertInertia(fn (Assert $page) => $page->where('pageCopy.banner.title', 'Discover PM'));
        $admin = User::factory()->create(['is_admin' => true, 'status' => 'active', 'onboarding_step' => 3, 'email_verified_at' => now()]);
        $this->actingAs($admin);
        $version = 0;
        foreach (PublicPageContent::defaults('discover-pm-public') as $section => $fields) {
            $this->get("/pmwayadmin/public-pages/discover-pm-public?section=$section")->assertInertia(fn (Assert $page) => $page->component('admin/PublicPageEditor')->where('section', $section));
            if ($section === 'intro') $fields['title'] = 'Your starting point';
            if ($section === 'career-5') $fields['title'] = 'Careers in Bangladesh';
            $this->put("/pmwayadmin/public-pages/discover-pm-public/$section", ['version' => $version++, 'content' => $fields])->assertSessionHasNoErrors();
        }
        Auth::logout();
        $this->get('/discover-pm')->assertInertia(fn (Assert $page) => $page->component('public/DiscoverPm')
            ->where('pageCopy.intro.title', 'Your starting point')
            ->where('pageCopy.career-5.title', 'Careers in Bangladesh')
            ->missing('profile')->missing('answers')->missing('goal'));
    }
}
