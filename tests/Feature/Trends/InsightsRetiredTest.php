<?php

namespace Tests\Feature\Trends;

use App\Domain\AI\Services\AiGateway;
use App\Domain\AI\Services\AiGuidedConnection;
use App\Domain\AI\Support\AiFailure;
use App\Domain\Billing\Queries\ModuleAccess;
use App\Jobs\DeliverInsightWeekly;
use App\Models\MasterDataOption;
use App\Models\User;
use App\Support\Admin\PageVisibility;
use App\Support\Admin\SiteNavigation;
use App\Support\Admin\StaffAccess;
use App\Support\ApplicationPath;
use App\Support\Home\HomepagePresentation;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Mail;
use Illuminate\Support\Facades\Queue;
use Tests\TestCase;

/** Newsroom replaces Insights while INSIGHTS_ENABLED is off. */
final class InsightsRetiredTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->withoutVite();
        config(['insights.enabled' => false, 'newsletter.enabled' => true]);
    }

    private function admin(): User
    {
        return User::factory()->create(['is_admin' => true, 'status' => 'active', 'email_verified_at' => now()]);
    }

    private function member(): User
    {
        return User::factory()->create(['onboarding_step' => 3, 'status' => 'active', 'email_verified_at' => now()]);
    }

    public function test_public_insights_pages_lead_to_newsroom_and_data_requests_end(): void
    {
        $articles = DB::table('trend_articles')->count();
        $slug = DB::table('trend_articles')->where('status', 'published')->value('slug') ?? 'example';
        foreach (['/insights', '/insights?page=2', '/insights/'.$slug, '/pm-trends', '/pm-trends/'.$slug] as $url) {
            $this->get($url)->assertStatus(302)->assertRedirect(ApplicationPath::url('/newsroom'));
        }
        $this->get('/newsroom')->assertOk();
        $this->getJson('/insights/'.$slug.'/comments')->assertNotFound();
        $this->get('/insights/'.$slug.'/cover/123e4567-e89b-12d3-a456-426614174000.webp')->assertNotFound();
        $this->actingAs($this->member())->postJson('/insights/subscription')->assertNotFound();
        $this->postJson('/insights/'.$slug.'/bookmark')->assertNotFound();
        $this->assertSame($articles, DB::table('trend_articles')->count());
    }

    public function test_admin_insights_pages_lead_to_the_newsletter_area(): void
    {
        $this->actingAs($this->admin());
        foreach (['/pmwayadmin/insight-reports', '/pmwayadmin/insight-reports/create', '/pmwayadmin/insight-reports/subscribers', '/pmwayadmin/trend-reports',
            '/pmwayadmin/ai/insights', '/pmwayadmin/ai/insights/dashboard', '/pmwayadmin/ai/insights/create', '/pmwayadmin/ai/career-trends', '/pmwayadmin/public-pages/insights'] as $url) {
            $this->get($url)->assertRedirect(ApplicationPath::url('/admin/newsletter'));
        }
        $this->postJson('/pmwayadmin/ai/insights/drafts')->assertNotFound();
        $this->postJson('/pmwayadmin/ai/editorial/trends')->assertNotFound();
        $this->get('/pmwayadmin/newsroom')->assertOk();
        // The member analytics page with a similar name is a different feature.
        $this->assertTrue(PageVisibility::matches('/dashboard/features/insights', '/dashboard/features/insights'));
    }

    public function test_saved_menu_homepage_and_staff_links_point_at_newsroom_once(): void
    {
        MasterDataOption::query()->where('category', 'header_menu')->delete();
        foreach (['/pm-trends' => 'PM Trends', '/members' => 'Members', '/newsroom' => 'Newsroom', '/insights' => 'Insights'] as $value => $label) {
            MasterDataOption::query()->create(['category' => 'header_menu', 'value' => $value, 'label' => $label, 'is_active' => true, 'sort_order' => 1]);
        }
        SiteNavigation::clearCache();
        $this->assertEqualsCanonicalizing([['href' => '/newsroom', 'label' => 'Newsroom'], ['href' => '/members', 'label' => 'Members']], SiteNavigation::links()['header']);

        $banner = HomepagePresentation::resolve(['homepage_v2' => ['trends' => ['heading' => 'Insights', 'button_label' => 'See what is new', 'button_url' => '/pm-trends']]])['trends'];
        $this->assertSame(['Newsroom', 'See what is new', '/newsroom'], [$banner['heading'], $banner['button_label'], $banner['button_url']]);
        $custom = HomepagePresentation::resolve(['homepage_v2' => ['trends' => ['heading' => 'Insights', 'button_url' => '/events']]])['trends'];
        $this->assertSame(['Insights', '/events'], [$custom['heading'], $custom['button_url']]);

        $admin = $this->admin();
        $this->assertStringNotContainsStringIgnoringCase('insight', json_encode(StaffAccess::navigation($admin)));
        $this->assertArrayNotHasKey('insights', StaffAccess::matrixModules());
        $this->assertContains('insights.view', StaffAccess::assignable());
        $this->assertArrayNotHasKey('trends', app(AiGuidedConnection::class)->options()['modules']);
    }

    public function test_newsroom_takes_over_plan_access_and_visibility(): void
    {
        $member = $this->member();
        $this->actingAs($member)->get('/newsroom')->assertOk();
        $published = ModuleAccess::baseline();
        $published['trends'] = [false, true, true];
        DB::table('membership_module_access')->updateOrInsert(['id' => 1], ['published' => json_encode($published)]);
        app(ModuleAccess::class)->forget();
        $this->get('/newsroom')->assertForbidden();
        $this->assertNotNull(PageVisibility::blocked(PageVisibility::disabled(['newsroom' => ['enabled' => false]]), '/newsroom/example'));
    }

    public function test_background_work_emails_and_paid_requests_stop(): void
    {
        Mail::fake();
        Queue::fake();
        $member = $this->member();
        DB::table('trend_subscribers')->insert(['user_id' => $member->id, 'created_at' => now(), 'updated_at' => now()]);
        app()->call([new DeliverInsightWeekly($member->id, now()->startOfWeek()->toDateString()), 'handle']);
        Mail::assertNothingOutgoing();

        config(['pm-ai.enabled' => true, 'pm-ai.editorial_enabled' => true]);
        $this->artisan('ai:prepare-trends')->assertSuccessful();
        Queue::assertNothingPushed();
        $requests = DB::table('ai_requests')->count();
        try {
            app(AiGateway::class)->submitEditorial('trend_draft', 1, []);
            $this->fail('Insights generation must be refused.');
        } catch (AiFailure $failure) {
            $this->assertSame('FEATURE_DISABLED', $failure->safeCode);
        }
        $this->assertSame($requests, DB::table('ai_requests')->count());
    }
}
