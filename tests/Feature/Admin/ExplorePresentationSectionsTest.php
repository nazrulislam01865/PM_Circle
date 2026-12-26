<?php

namespace Tests\Feature\Admin;

use App\Models\User;
use App\Support\Admin\AiOverviewPresentation;
use App\Support\Admin\PublicPageContent;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Storage;
use Inertia\Testing\AssertableInertia as Assert;
use Tests\TestCase;

final class ExplorePresentationSectionsTest extends TestCase
{
    use RefreshDatabase;

    public function test_admin_can_publish_menu_asset_and_copy_but_cannot_change_its_destination(): void
    {
        $this->withoutVite();
        Storage::fake('public');
        $admin = User::factory()->create(['is_admin'=>true,'status'=>'active','onboarding_step'=>3,'email_verified_at'=>now()]);
        $this->actingAs($admin);
        $fields = PublicPageContent::defaults('explore-menu')['resume'];
        $img = $this->postJson('/pmwayadmin/homepage/images', ['image'=>UploadedFile::fake()->image('symbol.png', 32, 32)])->assertOk()->json('url');
        $fields['iconImage'] = $img;
        $fields['title'] = 'Résumé studio';
        $this->put('/pmwayadmin/public-pages/explore-menu/resume', ['version'=>0, 'content'=>$fields + ['href'=>'/dashboard']])->assertSessionHasErrors('content');
        $this->put('/pmwayadmin/public-pages/explore-menu/resume', ['version'=>0, 'content'=>$fields])->assertSessionHasNoErrors();
        Auth::logout();
        $this->get('/explore-ai')->assertInertia(fn (Assert $page) => $page->where('exploreMenu.resume.iconImage', $img)->where('exploreMenu.resume.title', 'Résumé studio')->missing('exploreMenu.resume.href'));
        $this->put('/pmwayadmin/public-pages/explore-menu/resume', ['version'=>1, 'content'=>$fields])->assertRedirect();
    }

    public function test_ai_philosophy_and_resume_entry_respond_to_admin_edits_without_redefining_features(): void
    {
        $this->withoutVite();
        Storage::fake('public');
        $this->actingAs(User::factory()->create(['is_admin'=>true,'status'=>'active','onboarding_step'=>3,'email_verified_at'=>now()]));
        $image = $this->postJson('/pmwayadmin/homepage/images', ['image'=>UploadedFile::fake()->image('feature.png', 256, 192)])->assertOk()->json('url');
        $fields = PublicPageContent::defaults('explore-ai')['philosophy'];
        $fields['title'] = 'Test philosophy';
        $fields['photoImage'] = $image;
        $this->put('/pmwayadmin/public-pages/explore-ai/philosophy', ['version'=>0,'content'=>$fields])->assertSessionHasNoErrors();
        $r = PublicPageContent::defaults('ai-resume-assistant')['entry'];
        $r['guestTitle'] = 'Start a private résumé';
        $this->put('/pmwayadmin/public-pages/ai-resume-assistant/entry', ['version'=>0,'content'=>$r])->assertSessionHasNoErrors();
        Auth::logout();
        $this->get('/ai-resume-assistant')->assertInertia(fn (Assert $page) => $page->where('content.entry.guestTitle', $r['guestTitle'])->missing('resume')->missing('draft'));
        $this->get('/explore-ai')->assertInertia(fn (Assert $page) => $page->where('content.philosophy.title', 'Test philosophy')->where('content.philosophy.photoImage', $image)
            ->where('content.banner.title','Your potential.')->has('content.features.featureCards',7));
    }

    public function test_legacy_default_conversion_preserves_custom_sections_and_fixed_feature_records(): void
    {
        $old = json_decode(file_get_contents(resource_path('js/data/explore-ai-legacy-values.json')), true);
        $input = ['banner'=>$old['banner'], 'features'=>['title'=>$old['features']['title'], 'featureCards'=>[['id'=>'challenge','title'=>'Individually edited']]], 'cta'=>['primaryHref'=>'/learning']];
        $converted = AiOverviewPresentation::normalizeStored($input);
        $this->assertSame('Your potential.', $converted['banner']['title']);
        $this->assertSame('/learning', $converted['cta']['memberPrimaryHref']);
        $this->assertSame([['id'=>'challenge','title'=>'Individually edited']], $converted['features']['featureCards']);
        $this->assertSame($old['banner'], AiOverviewPresentation::normalizeStored($input + ['_currentSections'=>['banner'=>true]])['banner']);
    }
}
