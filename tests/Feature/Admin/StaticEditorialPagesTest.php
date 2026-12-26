<?php

namespace Tests\Feature\Admin;

use App\Models\User;
use App\Support\Admin\PublicPageContent;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Inertia\Testing\AssertableInertia as Assert;
use Tests\TestCase;

final class StaticEditorialPagesTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->withoutVite();
        // One test exercises every editable section in quick succession.
        $this->withoutMiddleware(\Illuminate\Routing\Middleware\ThrottleRequests::class);
    }

    public function test_saved_copy_reaches_each_real_public_surface_without_replacing_workflow_data(): void
    {
        $admin = User::factory()->create(['is_admin' => true, 'status' => 'active', 'email_verified_at' => now(), 'onboarding_step' => 3]);
        foreach ([
            ['policy-centre', '/terms?view=policies', 'policyCentre', 'public/Terms'],
            ['browser-data', '/terms?view=browser-data', 'browserData', 'public/Terms'],
            ['how-to-purchase', '/how-to-purchase', 'content', 'public/HowToPurchase'],
            ['public-support', '/help-center', 'content', 'public/Support'],
        ] as [$key, $url, $prop, $component]) {
            $this->actingAs($admin);
            $revision = 0;
            foreach (PublicPageContent::defaults($key) as $section => $fields) {
                $this->get("/pmwayadmin/public-pages/{$key}?section={$section}")->assertOk();
                $field = array_key_first($fields);
                $fields[$field] = "Edited {$section} title or copy";
                $this->put("/pmwayadmin/public-pages/{$key}/{$section}", ['version' => $revision++, 'content' => $fields])->assertRedirect()->assertSessionHasNoErrors();
            }
            auth()->logout();
            $this->get($url)->assertOk()->assertInertia(function (Assert $page) use ($key, $component, $prop) {
                $page->component($component);
                foreach (PublicPageContent::defaults($key) as $section => $fields) {
                    $field = array_key_first($fields);
                    $page->where("{$prop}.{$section}.{$field}", "Edited {$section} title or copy");
                }
                if ($key === 'public-support') $page->where('topics.4', 'Complaints')->where('contactAvailable', false);
            });
        }
        $this->get('/help-center')->assertInertia(fn (Assert $p) => $p->where('content.banner.title', 'Edited banner title or copy'));
        $this->get('/terms')->assertInertia(fn (Assert $p) => $p->has('legalPage')->missing('policyCentre')->missing('browserData'));
        $this->get('/help-center?guide=account-and-profile/notifications')->assertInertia(fn (Assert $p) => $p->component('support/HelpCentre')->where('copy.helpCentre.title', 'Edited helpCentre title or copy')->where('copy.guideReader.backLabel', 'Edited guideReader title or copy')->missing('copy.form'));
        $this->get('/privacy')->assertInertia(fn (Assert $p) => $p->has('legalPage')->missing('policyCentre')->missing('browserData'));
    }
    public function test_each_help_topic_is_independently_editable_without_changing_guide_addresses_or_support_topics(): void
    {
        $admin = User::factory()->create(['is_admin' => true, 'status' => 'active', 'email_verified_at' => now(), 'onboarding_step' => 3]);
        $this->actingAs($admin);
        $revision = 0;
        foreach (PublicPageContent::defaults('help-guides') as $key => $fields) {
            $fields['guide2Title'] = "Updated {$key} guide";
            $fields['guide2Step1'] = "Updated {$key} instruction";
            $this->get("/pmwayadmin/public-pages/help-guides?section={$key}")->assertOk()
                ->assertInertia(fn (Assert $page) => $page->where('section', $key));
            $this->put("/pmwayadmin/public-pages/help-guides/{$key}", ['version' => $revision++, 'content' => $fields])
                ->assertSessionHasNoErrors();
        }
        auth()->logout();
        $this->get('/help-center?guide=exams/2')->assertOk()->assertInertia(fn (Assert $page) => $page
            ->component('support/HelpCentre')->where('publicView', true)
            ->where('guideCopy.exams.guide2Title', 'Updated exams guide')
            ->where('guideCopy.payments.guide2Step1', 'Updated payments instruction')
            ->where('guideCopy.learning.guide1Title', 'Start a course'));
    }

    public function test_uploads_for_support_icons_and_policy_images_are_reused_in_public_and_signed_in_views(): void
    {
        \Illuminate\Support\Facades\Storage::fake('public');
        $admin = User::factory()->create(['is_admin' => true, 'status' => 'active', 'email_verified_at' => now(), 'onboarding_step' => 3]);
        $this->actingAs($admin);
        $file = \Illuminate\Http\UploadedFile::fake()->image('editorial.png', 75, 75);
        $url = $this->postJson('/pmwayadmin/homepage/images', ['image' => $file])->assertOk()->json('url');
        foreach ([['policy-centre','privacy','documentImage'], ['public-support','contactCards','emailIcon'], ['public-search','results','emptyIcon']] as [$page, $section, $field]) {
            $fields = PublicPageContent::defaults($page)[$section];
            $this->get("/pmwayadmin/public-pages/{$page}?section={$section}")->assertInertia(fn (Assert $p) => $p->where('mediaFields', fn ($fields) => collect($fields)->contains($field)));
            $this->put("/pmwayadmin/public-pages/{$page}/{$section}", ['version' => 0, 'content' => [...$fields, $field => $url]])->assertSessionHasNoErrors();
        }
        auth()->logout();
        $this->get('/privacy')->assertOk()->assertInertia(fn (Assert $p) => $p->where('policyFrame.documentImage', $url)->has('legalPage'));
        $this->get('/help-center')->assertOk()->assertInertia(fn (Assert $p) => $p->where('content.contactCards.emailIcon', $url)->where('contactAvailable', false));
        $this->get('/search')->assertOk()->assertInertia(fn (Assert $p) => $p->where('pageCopy.results.emptyIcon', $url));
    }

}
