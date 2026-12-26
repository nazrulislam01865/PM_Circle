<?php

namespace Tests\Feature\Admin;

use App\Models\HomePageContent;
use App\Models\User;
use App\Support\Home\HomepagePresentation;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Inertia\Testing\AssertableInertia as Assert;
use Tests\TestCase;

final class HomepageSectionControlTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->withoutVite();
    }

    public function test_section_updates_preserve_legacy_and_unrelated_content(): void
    {
        $page = HomePageContent::query()->firstOrCreate(['key'=>'home'], ['content'=>[]]);
        $legacy = $page->content;
        $before = HomepagePresentation::resolve($legacy);
        $version = (int) $page->fresh()->revision;
        $this->actingAs(User::factory()->create(['is_admin'=>true, 'onboarding_step'=>3, 'email_verified_at'=>now()]));
        $trends = array_replace(HomepagePresentation::editorContent($before)['trends'], ['heading'=>'Updated trends heading']);
        $payload = ['section'=>'trends', 'content'=>$trends, 'version'=>$version];
        $this->put('/pmwayadmin/homepage', $payload)->assertRedirect('/pmwayadmin/homepage?section=trends');
        $stored = $page->fresh()->content;
        $after = HomepagePresentation::resolve($stored);
        $this->assertSame('Updated trends heading', $after['trends']['heading']);
        $this->assertSame($before['hero'], $after['hero']);
        $this->assertSame($before['events'], $after['events']);
        $this->assertSame($version+1, (int) $page->fresh()->revision);
        foreach ($legacy as $key=>$value) if ($key !== 'homepage_growth') $this->assertSame($value, $stored[$key]);
        $this->put('/pmwayadmin/homepage', $payload)->assertSessionHasErrors('version');
        $events = array_replace($after['events'], ['enabled'=>false]);
        $this->put('/pmwayadmin/homepage', ['section'=>'events','content'=>$events,'version'=>$version+1])->assertRedirect();
        $this->get('/')->assertInertia(fn (Assert $view) => $view->component('public/Home')->where('content.trends.heading','Updated trends heading')->where('content.events.enabled',false)->has('events',0));
    }

    public function test_active_section_schemas_exclude_archived_controls_and_survive_save(): void
    {
        $page = HomePageContent::query()->firstOrCreate(['key'=>'home'], ['content'=>[]]);
        $page->update(['content'=>['homepage_v2'=>['skills'=>['heading'=>'Archived skills'], 'hero'=>['slides'=>[['title'=>'Existing custom headline','photo'=>'exam']]]]]]);
        $this->actingAs(User::factory()->create(['is_admin'=>true, 'onboarding_step'=>3, 'email_verified_at'=>now()]));
        $content = HomepagePresentation::editorContent(HomepagePresentation::resolve($page->content));
        $this->assertSame('Existing custom headline', $content['hero']['title']);
        $this->assertSame('', $content['hero']['accent']);
        $this->assertArrayNotHasKey('skills', $content);
        $this->assertArrayNotHasKey('slides', $content['hero']);
        $this->assertArrayNotHasKey('cards', $content['ai_features']);
        $this->assertArrayNotHasKey('compose_label', $content['community']);
        foreach ($content as $key=>$section) {
            $this->put('/pmwayadmin/homepage', ['section'=>$key,'content'=>$section,'version'=>$page->fresh()->revision])
                ->assertSessionHasNoErrors()->assertRedirect('/pmwayadmin/homepage?section='.$key);
        }
        $this->assertSame('Archived skills',data_get($page->fresh()->content,'homepage_v2.skills.heading'));
        $this->get('/pmwayadmin/homepage?section=skills')->assertInertia(fn (Assert $view) => $view
            ->where('selectedSection','hero')->missing('defaults.skills')->missing('content.hero.slides'));
    }

    public function test_news_preview_upload_and_public_projection_are_admin_only(): void
    {
        $page = HomePageContent::query()->firstOrCreate(['key'=>'home'], ['content'=>[]]);
        \Illuminate\Support\Facades\Storage::fake('public');
        $file = fn () => \Illuminate\Http\UploadedFile::fake()->image('news.png', 40, 30);
        $member = User::factory()->create(['onboarding_step'=>3,'email_verified_at'=>now()]);
        $this->actingAs($member)->post('/pmwayadmin/homepage/images', ['image'=>$file()])->assertForbidden();
        $this->actingAs($member)->put('/pmwayadmin/homepage', ['section'=>'trends','content'=>[],'version'=>1])->assertForbidden();
        $this->actingAs(User::factory()->create(['is_admin'=>true,'onboarding_step'=>3,'email_verified_at'=>now()]));
        $uploaded = $this->post('/pmwayadmin/homepage/images',['image'=>$file()])->assertOk()->json('url');
        $section = array_replace(HomepagePresentation::editorDefaults()['trends'],
            ['heading'=>'Editorial selection', 'image'=>$uploaded, 'alt'=>'Editorial preview']);
        $this->put('/pmwayadmin/homepage',['section'=>'trends','content'=>$section,'version'=>$page->fresh()->revision])
            ->assertSessionHasNoErrors()->assertRedirect();
        $this->get('/')->assertInertia(fn (Assert $view) => $view->where('content.trends.image',$uploaded)
            ->where('content.trends.heading','Editorial selection')->where('content.trends.alt','Editorial preview'));
        $section['image'] = 'https://example.com/not-uploaded.jpg';
        $this->put('/pmwayadmin/homepage',['section'=>'trends','content'=>$section,'version'=>$page->fresh()->revision])
            ->assertSessionHasErrors('content.image');
    }

    public function test_habit_icon_upload_save_remove_and_raster_validation(): void
    {
        $page = HomePageContent::query()->firstOrCreate(['key'=>'home'], ['content'=>[]]);
        \Illuminate\Support\Facades\Storage::fake('public');
        $this->actingAs(User::factory()->create(['is_admin'=>true,'onboarding_step'=>3,'email_verified_at'=>now()]));
        $svg = \Illuminate\Http\UploadedFile::fake()->createWithContent('not-a-raster.svg','<svg xmlns="http://www.w3.org/2000/svg"/>');
        $this->postJson('/pmwayadmin/homepage/images',['image'=>$svg])->assertUnprocessable()->assertJsonValidationErrors('image');
        $url = $this->post('/pmwayadmin/homepage/images',['image'=>\Illuminate\Http\UploadedFile::fake()->image('habit.png',64,64)])->assertOk()->json('url');
        $section = HomepagePresentation::editorDefaults()['habits'];
        $section['items'][0]['icon_image'] = $url;
        $this->put('/pmwayadmin/homepage',['section'=>'habits','content'=>$section,'version'=>$page->fresh()->revision])->assertSessionHasNoErrors();
        $this->get('/')->assertInertia(fn (Assert $view) => $view->where('content.habits.items.0.icon_image',$url));
        $section['items'][0]['icon_image'] = '';
        $this->put('/pmwayadmin/homepage',['section'=>'habits','content'=>$section,'version'=>$page->fresh()->revision])->assertSessionHasNoErrors();
        $this->get('/')->assertInertia(fn (Assert $view) => $view->where('content.habits.items.0.icon_image',null));
    }

    public function test_first_admin_save_initializes_a_missing_home_page_and_stale_first_save_is_rejected(): void
    {
        HomePageContent::query()->where('key','home')->delete();
        $this->actingAs(User::factory()->create(['is_admin'=>true,'onboarding_step'=>3,'email_verified_at'=>now()]));
        $this->get('/pmwayadmin/homepage?section=habits')->assertInertia(fn (Assert $view) => $view->where('configured',false)->where('version',0));
        $payload = ['section'=>'habits','content'=>HomepagePresentation::editorDefaults()['habits'],'version'=>0];
        $this->put('/pmwayadmin/homepage',$payload)->assertSessionHasNoErrors()->assertRedirect();
        $this->assertSame(1, (int) HomePageContent::query()->where('key','home')->value('revision'));
        $this->put('/pmwayadmin/homepage',$payload)->assertSessionHasErrors('version');
    }

    public function test_new_controls_start_at_the_released_home_design_not_the_old_slider(): void
    {
        $content = HomepagePresentation::editorContent(HomepagePresentation::resolve([]));
        $this->assertSame('Get better.', $content['hero']['title']);
        $this->assertSame('Every day.', $content['hero']['accent']);
        $this->assertSame('Make today count.', $content['join']['heading']);
        $this->assertSame('/register', $content['hero']['primary_url']);
        $this->assertSame('/interview-preparation', $content['ai_features']['button_url']);
        $this->assertSame(3, $content['courses']['limit']);
        $this->assertSame(2, $content['community']['limit']);
        $this->assertArrayNotHasKey('quick_links', $content);
    }

    public function test_unknown_fields_and_unsafe_destinations_are_rejected(): void
    {
        $page = HomePageContent::query()->firstOrCreate(['key'=>'home'], ['content'=>[]]);
        $version = (int) $page->fresh()->revision;
        $section = HomepagePresentation::editorDefaults()['trends'];
        $this->actingAs(User::factory()->create(['is_admin'=>true,'onboarding_step'=>3,'email_verified_at'=>now()]));
        $this->put('/pmwayadmin/homepage', ['section'=>'trends','content'=>array_replace($section,['button_url'=>'/pmwayadmin/dashboard']),'version'=>$version])->assertSessionHasErrors('content.button_url');
        $this->put('/pmwayadmin/homepage', ['section'=>'trends','content'=>array_replace($section,['removed_jobs'=>true]),'version'=>$version])->assertSessionHasErrors('content');
        $this->put('/pmwayadmin/homepage', ['section'=>'careers','content'=>$section,'version'=>$version])->assertSessionHasErrors('section');
        $this->assertSame($version,(int) $page->fresh()->revision);
    }
}
