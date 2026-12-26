<?php

namespace Tests\Feature\Admin;

use App\Models\AdminRole;
use App\Models\HomePageContent;
use App\Models\User;
use App\Support\Admin\ModuleControl;
use App\Support\Admin\PageVisibility;
use App\Support\Admin\StaffAccess;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Mail;
use Illuminate\Support\Facades\Route;
use Illuminate\Support\Str;
use Inertia\Testing\AssertableInertia as Assert;
use Tests\TestCase;

final class ModuleControlTest extends TestCase
{
    use RefreshDatabase;

    /** One guest-readable entry page per module. */
    private const GUEST_PAGES = ['courses' => '/learning', 'exams' => '/exam-simulator/pmp', 'daily_challenge' => '/daily-challenge', 'newsroom' => '/newsroom',
        'events' => '/events', 'community' => '/community', 'members' => '/members', 'resume' => '/ai-resume-assistant', 'explore_ai' => '/explore-ai'];

    private const MEMBER_PAGES = ['courses' => '/dashboard/learning', 'exams' => '/exams/pmp', 'daily_challenge' => '/dashboard/daily-challenge', 'newsroom' => '/newsroom',
        'events' => '/events', 'community' => '/community', 'members' => '/members', 'resume' => '/dashboard/resume-assistant', 'explore_ai' => '/explore-ai',
        'interview' => '/interview-preparation', 'achievements' => '/dashboard/features/achievements'];

    protected function setUp(): void
    {
        parent::setUp();
        $this->withoutVite();
        config(['newsletter.enabled' => true]);
        PageVisibility::clearCache();
    }

    private function admin(array $attributes = []): User
    {
        return User::factory()->create(['is_admin' => true, 'status' => 'active', 'email_verified_at' => now(), 'onboarding_step' => 3, ...$attributes]);
    }

    private function member(): User
    {
        return User::factory()->create(['is_admin' => false, 'status' => 'active', 'email_verified_at' => now(), 'onboarding_step' => 3]);
    }

    private function switch(string $module, bool $public, bool $members, string $message = ''): void
    {
        $record = HomePageContent::query()->firstOrNew(['key' => ModuleControl::KEY]);
        $record->forceFill(['content' => [...($record->content ?? []), $module => compact('public', 'members', 'message')], 'revision' => ($record->revision ?? 0) + 1])->save();
        PageVisibility::clearCache();
    }

    public function test_every_module_defaults_on_and_can_be_switched_per_audience(): void
    {
        $member = $this->member();
        $this->assertSame(array_keys(ModuleControl::MODULES), array_keys(self::MEMBER_PAGES));
        foreach (self::GUEST_PAGES as $module => $url) {
            Auth::logout();
            $this->assertNotSame(503, $this->get($url)->status(), $module.' defaults on');
            $this->switch($module, false, true);
            $this->get($url)->assertStatus(503)->assertInertia(fn (Assert $page) => $page->component('public/PageUnavailable')
                ->where('signIn', true)->where('reason', ModuleControl::SIGN_IN_MESSAGE));
            $this->assertNotSame(503, $this->actingAs($member)->get(self::MEMBER_PAGES[$module])->status(), $module.' stays on for members');
            $this->switch($module, true, false);
            $this->get(self::MEMBER_PAGES[$module])->assertStatus(503);
            Auth::logout();
            $this->assertNotSame(503, $this->get($url)->status(), $module.' stays on for visitors');
            $this->switch($module, true, true);
        }
        foreach (['interview', 'achievements'] as $module) {
            $this->assertNotSame(503, $this->actingAs($member)->get(self::MEMBER_PAGES[$module])->status());
            // The unused public switch must not affect a module that has no public pages.
            $this->switch($module, false, true);
            $this->assertNotSame(503, $this->get(self::MEMBER_PAGES[$module])->status());
            $this->switch($module, true, false);
            $this->get(self::MEMBER_PAGES[$module])->assertStatus(503);
            Auth::logout();
            $this->get(self::MEMBER_PAGES[$module])->assertRedirect(route('login'));
            $this->assertFalse(PageVisibility::available(self::MEMBER_PAGES[$module]), 'visitors do not see its links either');
            $this->switch($module, true, true);
        }
    }

    public function test_switching_one_module_off_leaves_the_others_and_essential_pages_alone(): void
    {
        $rulesFor = fn (string $module) => ModuleControl::disabled([$module => ['public' => false, 'members' => false]], ModuleControl::MEMBERS);
        foreach (array_keys(ModuleControl::MODULES) as $module) {
            foreach (self::MEMBER_PAGES as $other => $url) {
                $this->assertSame($module === $other, PageVisibility::blocked($rulesFor($module), $url) !== null, "$module against $url");
            }
        }
        $all = ModuleControl::disabled(array_fill_keys(array_keys(ModuleControl::MODULES), ['public' => false, 'members' => false]), ModuleControl::MEMBERS);
        foreach (['/', '/dashboard', '/login', '/register', '/join/step/2', '/forgot-password', '/membership', '/pricing', '/settings/account', '/settings/profile',
            '/billing/orders/1', '/terms', '/privacy', '/contact', '/help-center', '/notifications/feed', '/webhooks/payments/bkash', '/admin/module-control', '/ai/wallet', '/ai/requests', '/up'] as $path) {
            $this->assertNull(PageVisibility::blocked($all, $path), $path);
        }
    }

    public function test_admin_saves_settings_with_validation_and_version_protection(): void
    {
        $this->get('/pmwayadmin/module-control')->assertRedirect();
        $this->actingAs($this->member())->get('/pmwayadmin/module-control')->assertForbidden();
        $this->put('/pmwayadmin/module-control', ['version' => 0, 'modules' => ['events' => ['public' => false, 'members' => false]]])->assertForbidden();

        $admin = $this->admin();
        $this->actingAs($admin)->get('/pmwayadmin/module-control')->assertOk()->assertInertia(fn (Assert $page) => $page->component('admin/ModuleControl')
            ->has('modules', count(ModuleControl::MODULES))->where('version', 0)->where('modules.0.public', true)->where('modules.0.members', true));
        $this->put('/pmwayadmin/module-control', ['version' => 0, 'modules' => ['events' => ['public' => false, 'members' => false, 'message' => ' Back in May. ']]])
            ->assertRedirect()->assertSessionHasNoErrors();
        $this->assertSame($admin->id, HomePageContent::query()->where('key', ModuleControl::KEY)->value('updated_by'));
        $this->get('/pmwayadmin/module-control')->assertInertia(fn (Assert $page) => $page->where('version', 1)->where('updatedBy', $admin->name)->where('pageVisibility', []));
        $this->get('/pmwayadmin/events')->assertOk();
        // Staff browse the site as registered users.
        $this->get('/events')->assertStatus(503)->assertInertia(fn (Assert $page) => $page->where('reason', 'Back in May.')->where('signIn', false));

        $this->put('/pmwayadmin/module-control', ['version' => 0, 'modules' => ['events' => ['public' => true, 'members' => true]]])->assertSessionHasErrors('version');
        $this->put('/pmwayadmin/module-control', ['version' => 1, 'modules' => ['dashboard' => ['public' => false, 'members' => false]]])->assertSessionHasErrors('modules');
        $this->put('/pmwayadmin/module-control', ['version' => 1, 'modules' => ['events' => ['public' => 'maybe', 'members' => true]]])->assertSessionHasErrors('modules.events.public');
        // Saving one module keeps the others.
        $this->put('/pmwayadmin/module-control', ['version' => 1, 'modules' => ['courses' => ['public' => false, 'members' => true]]])->assertSessionHasNoErrors();
        $this->get('/events')->assertStatus(503);
        $this->put('/pmwayadmin/module-control', ['version' => 2, 'modules' => ['events' => ['public' => true, 'members' => true]]])->assertSessionHasNoErrors();
        $this->get('/events')->assertOk();
    }

    public function test_delegated_staff_need_the_visibility_permission(): void
    {
        $viewer = $this->admin(['admin_role_id' => AdminRole::create(['name' => 'Viewer', 'level' => 10, 'permissions' => ['visibility.view']])->id]);
        $this->actingAs($viewer)->get('/pmwayadmin/module-control')->assertOk();
        $this->put('/pmwayadmin/module-control', ['version' => 0, 'modules' => ['events' => ['public' => false, 'members' => false]]])->assertForbidden();
        $this->assertContains('/admin/module-control', array_column(StaffAccess::navigation($viewer), 'href'));
        $other = $this->admin(['admin_role_id' => AdminRole::create(['name' => 'Other', 'level' => 10, 'permissions' => ['events.view']])->id]);
        $this->actingAs($other)->get('/pmwayadmin/module-control')->assertForbidden();
    }

    public function test_actions_and_data_requests_are_blocked_and_menus_receive_the_rule(): void
    {
        $member = $this->member();
        $this->switch('community', false, false);
        $this->switch('courses', false, false);
        $this->actingAs($member)->postJson('/posts', ['body' => 'Hello'])->assertStatus(503)->assertJsonPath('code', 'page_unavailable');
        $this->getJson('/community/feed-page')->assertStatus(503);
        $this->postJson('/learning/courses/example/enroll')->assertStatus(503);
        $this->getJson('/ai/lesson-session')->assertStatus(503);
        $this->assertSame(0, DB::table('posts')->where('author_id', $member->id)->count());
        $this->get('/dashboard')->assertOk()->assertInertia(fn (Assert $page) => $page->where('pageVisibility.0.key', 'module:courses')->where('pageVisibility.1.key', 'module:community'));
        Auth::logout();
        $this->get('/')->assertOk()->assertInertia(fn (Assert $page) => $page->where('courses', [])->where('posts', []));
    }

    public function test_shared_ai_endpoints_follow_the_module_for_registered_users(): void
    {
        $member = $this->member();
        $request = fn () => ['client_request_key' => (string) Str::uuid(), 'feature' => 'resume_rewrite', 'accepted_max_credits' => 10];
        $this->switch('resume', false, true);
        $this->assertTrue(ModuleControl::allowsAi('resume_rewrite'));
        $this->switch('resume', true, false);
        $this->assertFalse(ModuleControl::allowsAi('resume_rewrite'));
        $this->assertTrue(ModuleControl::allowsAi('pmp_explain'));
        // Staff editorial work is never tied to a member-facing switch.
        foreach (['scenario_generate', 'newsletter_write'] as $feature) $this->assertTrue(ModuleControl::allowsAi($feature));
        $response = $this->actingAs($member)->postJson('/ai/requests', $request());
        if ($response->status() !== 422) $response->assertStatus(503)->assertJsonPath('code', 'FEATURE_DISABLED');
        $this->assertSame(0, DB::table('ai_requests')->where('user_id', $member->id)->count());
    }

    public function test_emails_skip_links_into_a_module_that_is_off(): void
    {
        $this->assertTrue(ModuleControl::availableToMembers('/events/example'));
        $this->switch('events', true, false);
        foreach (['/events/example', '/home/events/example', '/events?page=2'] as $url) $this->assertFalse(ModuleControl::availableToMembers($url), $url);
        $this->assertTrue(ModuleControl::availableToMembers('/membership'));

        Mail::fake();
        $member = $this->member();
        $member->forceFill(['account_preferences' => ['mail' => true, 'digest' => 'Instant', 'inapp' => true]])->save();
        $due = now()->subMinute()->startOfSecond()->toDateTimeString();
        $id = (string) Str::uuid();
        DB::table('notifications')->insert(['id' => $id, 'type' => 'event', 'notifiable_type' => User::class, 'notifiable_id' => $member->id, 'event_key' => 'event-registration:1',
            'data' => json_encode(['message' => 'Registered', 'url' => '/events/example']), 'in_app' => true, 'email_due_at' => $due, 'email_status' => 'pending', 'created_at' => now(), 'updated_at' => now()]);
        app()->call([new \App\Jobs\DeliverActivityEmail($member->id, $due), 'handle']);
        $this->assertSame('skipped', DB::table('notifications')->where('id', $id)->value('email_status'));
    }

    public function test_staff_keep_the_images_used_by_admin_editors_only(): void
    {
        $this->switch('courses', false, false);
        $course = \App\Models\LearningCourse::query()->value('id') ?? $this->fail('The migrations provide at least one course.');
        $url = '/learning/editor-media/'.$course.'/public/'.str_repeat('a', 40).'.png';
        $this->actingAs($this->member())->get($url)->assertStatus(503);
        $this->assertNotSame(503, $this->actingAs($this->admin())->get($url)->status());
        $this->get('/learning')->assertStatus(503);
    }

    public function test_page_visibility_switches_a_full_module_and_keeps_its_page_choices(): void
    {
        $admin = $this->admin();
        $hideDetails = ['course-details' => ['enabled' => false, 'reason' => 'Details hidden.']];
        $this->actingAs($admin)->get('/pmwayadmin/page-visibility')->assertOk()->assertInertia(fn (Assert $page) => $page->component('admin/PageVisibility')
            ->has('modules', count(ModuleControl::MODULES))->where('moduleVersion', 0)
            ->where('pages', fn ($pages) => collect($pages)->firstWhere('key', 'certificate-details')['module'] === 'courses'
                && collect($pages)->firstWhere('key', 'home')['module'] === null && collect($pages)->firstWhere('key', 'login')['module'] === null));

        // One save turns the module off and records a page choice inside it.
        $this->put('/pmwayadmin/page-visibility', ['version' => 0, 'module_version' => 0, 'settings' => $hideDetails,
            'modules' => ['courses' => ['public' => false, 'members' => false, 'message' => 'Courses return soon.']]])->assertRedirect()->assertSessionHasNoErrors();
        $this->get('/learning')->assertStatus(503)->assertInertia(fn (Assert $page) => $page->where('reason', 'Courses return soon.'));
        $this->get('/events')->assertOk();
        // Module control shows the same switch.
        $this->get('/pmwayadmin/module-control')->assertInertia(fn (Assert $page) => $page->where('version', 1)->where('modules.0.public', false)->where('modules.0.members', false));
        Auth::logout();
        $this->get('/learning')->assertStatus(503);

        // Turning it on again applies the page choice that was kept.
        $this->actingAs($admin)->put('/pmwayadmin/page-visibility', ['version' => 1, 'module_version' => 1, 'settings' => $hideDetails,
            'modules' => ['courses' => ['public' => true, 'members' => true, 'message' => '']]])->assertSessionHasNoErrors();
        $this->assertNotSame(503, $this->get('/learning')->status());
        $this->get('/learning/courses/example')->assertStatus(503)->assertInertia(fn (Assert $page) => $page->where('reason', 'Details hidden.'));

        // Saving only pages never touches the modules, even if they changed elsewhere meanwhile.
        $this->switch('events', false, false);
        $this->put('/pmwayadmin/page-visibility', ['version' => 2, 'module_version' => 0, 'settings' => ['about' => ['enabled' => true]], 'modules' => []])->assertSessionHasNoErrors();
        $this->get('/events')->assertStatus(503);
        // A module conflict saves nothing at all.
        $this->put('/pmwayadmin/page-visibility', ['version' => 3, 'module_version' => 0, 'settings' => ['about' => ['enabled' => false]],
            'modules' => ['events' => ['public' => true, 'members' => true]]])->assertSessionHasErrors('version');
        $this->get('/about')->assertOk();
        $this->get('/events')->assertStatus(503);
        $this->put('/pmwayadmin/page-visibility', ['version' => 3, 'settings' => ['about' => ['enabled' => true]], 'modules' => ['events' => ['public' => true, 'members' => true]]])->assertSessionHasErrors('module_version');
        $this->put('/pmwayadmin/page-visibility', ['version' => 3, 'module_version' => 3, 'settings' => ['about' => ['enabled' => true]], 'modules' => ['home' => ['public' => false, 'members' => false]]])->assertSessionHasErrors('modules');
    }

    public function test_catalog_references_real_page_families_and_ai_features(): void
    {
        foreach (ModuleControl::MODULES as $key => $module) {
            foreach ($module['pages'] as $page) $this->assertArrayHasKey($page, PageVisibility::PAGES, $key);
            foreach ($module['ai'] as $feature) $this->assertArrayHasKey($feature, \App\Domain\AI\Services\AiFeatureCatalog::FEATURES, $key);
        }
        $this->assertTrue(Route::has('admin.module-control.edit'));
        // No module route may sit outside its module's rule.
        $prefixes = ['learning' => 'courses', 'dashboard/learning' => 'courses', 'saved-courses' => 'courses', 'exams' => 'exams', 'simulators' => 'exams', 'exam-simulator' => 'exams',
            'scenarios' => 'daily_challenge', 'daily-challenge' => 'daily_challenge', 'dashboard/daily-challenge' => 'daily_challenge', 'newsroom' => 'newsroom', 'newsletter' => 'newsroom',
            'events' => 'events', 'community' => 'community', 'posts' => 'community', 'saved-posts' => 'community', 'members' => 'members', 'interview-preparation' => 'interview',
            'dashboard/resume-assistant' => 'resume', 'ai-resume-assistant' => 'resume', 'explore-ai' => 'explore_ai'];
        $checked = 0;
        foreach (Route::getRoutes() as $route) {
            $uri = '/'.trim($route->uri(), '/');
            foreach ($prefixes as $prefix => $module) {
                if ($uri !== '/'.$prefix && ! str_starts_with($uri, '/'.$prefix.'/')) continue;
                $rules = ModuleControl::disabled([$module => ['public' => false, 'members' => false]], ModuleControl::MEMBERS);
                $this->assertNotNull(PageVisibility::blocked($rules, preg_replace('/\{[^}]+\}/', '1', $uri)), $uri);
                $checked++;
            }
        }
        $this->assertGreaterThan(100, $checked);
    }
}
