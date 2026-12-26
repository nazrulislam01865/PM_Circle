<?php

namespace Tests\Feature\Admin;

use App\Models\Scenario;
use App\Models\User;
use App\Support\Admin\PublicPageContent;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Auth;
use Inertia\Testing\AssertableInertia as Assert;
use Tests\TestCase;

final class DailyChallengePublicContentTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->withoutVite();
        PublicPageContent::clear('daily-challenge');
    }

    public function test_admin_can_edit_each_section_and_real_published_content_stays_authoritative(): void
    {
        $scenario = Scenario::query()->create([
            'slug' => 'editorial-check', 'title' => 'Published challenge', 'summary' => 'Published summary',
            'situation' => 'Published situation.', 'topics' => ['Risk'], 'known_facts' => [], 'focus' => 'Risk',
            'difficulty' => 'Intermediate', 'minutes' => 7, 'status' => 'published',
            'published_at' => now(), 'daily_slot' => now('Asia/Dhaka')->toDateString(),
        ]);
        $this->get('/daily-challenge')->assertOk()->assertInertia(fn (Assert $page) => $page
            ->where('content.banner.title', 'Daily Challenge')->where('featured.title', 'Published challenge'));

        $admin = User::factory()->create(['is_admin' => true, 'status' => 'active', 'onboarding_step' => 3, 'email_verified_at' => now()]);
        $this->actingAs($admin);
        $version = 0;
        $expected = [];
        foreach (PublicPageContent::defaults('daily-challenge') as $section => $fields) {
            $key = array_key_first($fields);
            $fields[$key] = "Edited $section";
            $expected[$section] = $fields;
            $this->get("/pmwayadmin/public-pages/daily-challenge?section=$section")->assertOk()
                ->assertInertia(fn (Assert $page) => $page->where('section', $section));
            $this->put("/pmwayadmin/public-pages/daily-challenge/$section", ['version' => $version++, 'content' => $fields])
                ->assertRedirect()->assertSessionHasNoErrors();
        }
        $this->put('/pmwayadmin/public-pages/daily-challenge/banner', ['version' => 0, 'content' => $expected['banner']])
            ->assertSessionHasErrors('version');

        Auth::logout();
        $this->get('/daily-challenge')->assertOk()->assertInertia(fn (Assert $page) => $page
            ->component('scenarios/Index')->where('content', $expected)
            ->where('featured.slug', $scenario->slug)->where('featured.title', 'Published challenge')
            ->where('featured.summary', 'Published summary')->where('featured.minutes', 7)
            ->where('scenarios.data.0.title', 'Published challenge')->where('canInteract', false));
        $this->get('/scenarios/'.$scenario->slug)->assertOk()->assertInertia(fn (Assert $page) => $page
            ->component('scenarios/Show')->where('content.detail.libraryLabel', 'Edited detail')
            ->where('scenario.title', 'Published challenge')->where('scenario.situation', 'Published situation.'));
    }

    public function test_regular_member_cannot_edit_challenge_sections_or_change_dynamic_feature_fields(): void
    {
        $url = '/pmwayadmin/public-pages/daily-challenge/featured';
        $member = User::factory()->create(['is_admin' => false, 'status' => 'active', 'onboarding_step' => 3, 'email_verified_at' => now()]);
        $fields = PublicPageContent::defaults('daily-challenge')['featured'];
        $this->actingAs($member)->put($url, ['version' => 0, 'content' => $fields])->assertForbidden();
        $admin = User::factory()->create(['is_admin' => true, 'status' => 'active', 'onboarding_step' => 3, 'email_verified_at' => now()]);
        $this->actingAs($admin)->put($url, ['version' => 0, 'content' => $fields + ['title' => 'Replace live challenge']])
            ->assertSessionHasErrors('content');
        $this->assertDatabaseMissing('home_page_contents', ['key' => PublicPageContent::key('daily-challenge')]);
    }
}
