<?php

namespace Tests\Feature\Admin;

use App\Models\User;
use App\Support\ApplicationPath;
use App\Support\Exam\PmpPublicContent;
use App\Support\Admin\HomepageMasterData;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Inertia\Testing\AssertableInertia as Assert;
use App\Support\Admin\SiteFooterValidation;
use Illuminate\Support\Facades\Route;
use Tests\TestCase;

final class FooterMountedRouteValidationTest extends TestCase
{
    use RefreshDatabase;

    public function test_actual_admin_default_footer_save_with_one_social_edit_succeeds_in_current_launch_mode(): void
    {
        $this->withoutVite();
        $admin=User::factory()->create(['is_admin'=>true,'status'=>'active','onboarding_step'=>3,'email_verified_at'=>now()]);
        $this->actingAs($admin)->get(ApplicationPath::url('/admin/footer'))->assertOk()->assertInertia(fn (Assert $page)=>$page->component('admin/SiteFooterEditor')->where('version',0));
        $before=PmpPublicContent::load();
        $footer=$before['footer'];
        $footer['socials'][0]['label']='Synthetic QA-only account';
        $footer['socials'][0]['href']='https://example.org/qa-only-profile';
        $this->put(ApplicationPath::url('/admin/footer'),['footer'=>$footer,'version'=>0])->assertRedirect(ApplicationPath::url('/admin/footer'))->assertSessionHasNoErrors();
        $after=PmpPublicContent::load();
        $this->assertSame($footer['socials'][0]['href'],$after['footer']['socials'][0]['href']);
        $this->assertSame($before['footer']['columns'],$after['footer']['columns']);
        $this->assertSame($before['hero'],$after['hero']);
        $this->get(ApplicationPath::url('/admin/footer'))->assertInertia(fn (Assert $page)=>$page->where('version',1)->where('footer.socials.0.href','https://example.org/qa-only-profile'));
    }

    public function test_logical_and_mounted_footer_route_validation_preserves_privileged_route_rejection(): void
    {
        foreach ([false, true] as $mounted) {
            config(['launch.enabled' => $mounted]);
            $prefix = $mounted ? '/home' : '';
            Route::get($prefix.'/footer-regression-public', fn () => 'public');
            Route::get($prefix.'/pmwayadmin/footer-regression-private', fn () => 'private');
            Route::get($prefix.'/careers/footer-regression-retired', fn () => 'retired');
            Route::get($prefix.'/footer-regression-protected', fn () => 'private')->middleware('pm.admin');
            $this->assertTrue(HomepageMasterData::isAllowedNewValue('footer_menu', '/footer-regression-public'));
            $this->assertTrue(SiteFooterValidation::safeDestination('/home/footer-regression-public#section'));
            $this->assertTrue(SiteFooterValidation::safeDestination('https://example.org/qa-profile'));
            foreach (['/admin/footer-regression-private','/home/admin/footer-regression-private','/pmwayadmin/footer-regression-private','/home/pmwayadmin/footer-regression-private','/footer-regression-protected','/home/footer-regression-protected','/home/careers/footer-regression-retired','/unknown-regression-path','//external.example','/home//admin','/footer-regression-public?unsafe=1','https://user:secret@example.org'] as $value) {
                $this->assertFalse(SiteFooterValidation::safeDestination($value), $value);
            }
        }
    }
}
