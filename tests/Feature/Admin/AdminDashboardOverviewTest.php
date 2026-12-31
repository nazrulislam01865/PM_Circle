<?php

namespace Tests\Feature\Admin;

use App\Models\AdminRole;
use App\Models\Post;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Inertia\Testing\AssertableInertia as Assert;
use Tests\TestCase;

final class AdminDashboardOverviewTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->withoutVite();
        Cache::flush();
    }

    private function admin(): User
    {
        return User::factory()->create([
            'is_admin' => true, 'status' => 'active', 'onboarding_step' => 3,
            'email_verified_at' => now(),
        ]);
    }

    public function test_admin_dashboard_is_protected_and_has_a_dynamic_overview(): void
    {
        $this->get('/pmwayadmin/dashboard')->assertRedirect();
        $member = User::factory()->create(['is_admin' => false, 'email_verified_at' => now()]);
        $this->actingAs($member)->get('/pmwayadmin/dashboard')->assertForbidden();

        $this->actingAs($this->admin())->get('/pmwayadmin/dashboard?days=30')->assertOk()->assertInertia(
            fn (Assert $page) => $page->component('admin/Dashboard')
                ->where('days', 30)
                ->has('series', 30)
                ->has('stats.members')
                ->has('stats.learners')
                ->has('stats.questionSets')
                ->has('stats.aiRequestsToday')
                ->has('stats.posts')
                ->has('stats.enrollments')
                ->has('mix', 5)
                ->has('health')
                ->has('interview')
        );
    }

    public function test_metrics_and_pending_reviews_come_from_database_not_demo_numbers(): void
    {
        $admin = $this->admin();
        $author = User::factory()->create([
            'status' => 'active', 'is_admin' => false, 'email_verified_at' => now(),
        ]);
        $post = Post::create([
            'author_id' => $author->id, 'body' => 'Real community announcement',
            'visibility' => 'public', 'status' => 'published', 'published_at' => now(),
        ]);
        DB::table('post_reports')->insert([
            'post_id' => $post->id, 'reporter_id' => $admin->id,
            'reason' => 'other', 'status' => 'pending', 'created_at' => now(), 'updated_at' => now(),
        ]);
        DB::table('learning_demo_course_enrollments')->insert([
            'user_id' => $author->id, 'course_slug' => 'real-learning-course',
            'created_at' => now(), 'updated_at' => now(),
        ]);

        Cache::flush();
        $this->actingAs($admin)->get('/pmwayadmin/dashboard')->assertOk()->assertInertia(
            fn (Assert $page) => $page->component('admin/Dashboard')
                ->where('stats.members.value', 1)
                ->where('stats.learners.value', 1)
                ->where('stats.posts.value', 1)
                ->where('stats.enrollments.value', 1)
                ->where('pendingReviewCount', 1)
                ->where('pending.0.count', 1)
                ->where('pending.0.href', '/admin/post-reports')
        );
    }

    public function test_new_members_and_their_onboarding_are_listed_only_for_membership_staff(): void
    {
        $admin = $this->admin();
        $done = User::factory()->create(['name' => 'Finished Member', 'onboarding_step' => 3, 'created_at' => now()->subHours(2)]);
        $done->profile()->updateOrCreate([], ['role' => 'Project Manager', 'editor_details' => ['current_organization' => 'Example Builders']]);
        User::factory()->create(['name' => 'Waiting Member', 'onboarding_step' => 2, 'created_at' => now()->subHour()]);
        User::factory()->create(['name' => 'Older Member', 'onboarding_step' => 2, 'created_at' => now()->subDays(20)]);

        $this->actingAs($admin)->get('/pmwayadmin/dashboard')->assertInertia(fn (Assert $page) => $page
            ->where('onboarding.joined', 2)->where('onboarding.completed', 1)->where('onboarding.unfinished', 1)
            ->has('onboarding.members', 2)
            ->where('onboarding.members.0.name', 'Waiting Member')->where('onboarding.members.0.stage', 'plan')
            ->where('onboarding.members.1.company', 'Example Builders')->where('onboarding.members.1.profession', 'Project Manager')
            ->where('onboarding.members.1.stage', 'completed')->missing('onboarding.members.1.email'));
        $this->get('/pmwayadmin/dashboard?days=30')->assertInertia(fn (Assert $page) => $page->where('onboarding.joined', 3));

        $role = AdminRole::query()->create(['name' => 'Dashboard only', 'level' => 10, 'permissions' => ['dashboard.view']]);
        $staff = User::factory()->create(['is_admin' => true, 'status' => 'active', 'email_verified_at' => now(), 'admin_role_id' => $role->id]);
        $this->actingAs($staff)->get('/pmwayadmin/dashboard')->assertOk()->assertInertia(fn (Assert $page) => $page->where('onboarding', null));
    }

    public function test_unexpected_query_values_use_a_safe_default(): void
    {
        $this->actingAs($this->admin())->get('/pmwayadmin/dashboard?days[]=90')->assertOk()->assertInertia(
            fn (Assert $page) => $page->component('admin/Dashboard')->where('days', 7)->has('series', 7)
        );
    }
}
