<?php

namespace Tests\Feature\Admin;

use App\Models\AdminRole;
use App\Models\LearningCourse;
use App\Models\Post;
use App\Models\User;
use App\Services\Learning\CourseDraftReview;
use App\Support\Admin\StaffAccess;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Queue;
use Illuminate\Support\Facades\Route;
use Illuminate\Support\Facades\Storage;
use Inertia\Testing\AssertableInertia as Assert;
use Tests\TestCase;

final class StaffAccessTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->withoutVite();
    }

    private function admin(?AdminRole $role = null): User
    {
        return User::factory()->create(['is_admin' => true, 'status' => 'active', 'email_verified_at' => now(), 'admin_role_id' => ($role ?? AdminRole::query()->where('is_system', true)->sole())->id]);
    }

    private function contributor(): AdminRole
    {
        return AdminRole::query()->where('name', 'Course Contributor')->sole();
    }

    public function test_all_administrative_routes_have_an_explicit_inventory_entry(): void
    {
        $map = config('admin-access.routes');
        $reserved = ['admin.logout', 'admin.notifications.feed', 'admin.notifications.read', 'admin.notifications.read-all'];
        $actual = [];
        foreach (Route::getRoutes() as $route) {
            if (! in_array('pm.admin', $route->gatherMiddleware(), true)) {
                continue;
            }
            $name = $route->getName();
            $this->assertNotNull($name, 'Unnamed admin route: '.$route->uri());
            if (in_array($name, $reserved, true)) {
                continue;
            }
            $this->assertArrayHasKey($name, $map, 'Unmapped admin route: '.$route->uri());
            $this->assertContains($map[$name], StaffAccess::assignable());
            $actual[] = $name;
        }
        $this->assertEqualsCanonicalizing(array_keys($map), $actual);
    }

    public function test_contributor_can_import_edit_and_upload_draft_but_cannot_publish_or_access_other_modules(): void
    {
        Storage::fake('local');
        $contributor = $this->admin($this->contributor());
        $this->actingAs($contributor)->get('/pmwayadmin/dashboard')->assertRedirect('/pmwayadmin/learning/courses');
        $this->get('/pmwayadmin/learning/courses')->assertOk()->assertInertia(fn (Assert $page) => $page
            ->component('admin/LearningCourses')->where('adminAccess.unrestricted', false)
            ->where('adminAccess.permissions', ['courses.view', 'courses.create', 'courses.edit_all', 'courses.upload', 'courses.export'])->has('adminAccess.navigation', 7));
        foreach (['/pmwayadmin/staff-access', '/pmwayadmin/master-data', '/pmwayadmin/ai/workspace/keys', '/pmwayadmin/learning/courses/catalog-settings', '/pmwayadmin/events', '/pmwayadmin/notifications/feed'] as $path) {
            $this->getJson($path)->assertForbidden();
        }
        $this->get('/pmwayadmin/learning/courses/create')->assertOk();
        $this->postJson('/pmwayadmin/learning/courses', ['course_payload' => json_encode(['is_published' => true])])->assertForbidden();
        $root = '/pmwayadmin/learning/courses/import';
        $file = UploadedFile::fake()->createWithContent('courses.xlsx', file_get_contents(base_path('tests/Fixtures/learning/course-workbook.xlsx')));
        $token = $this->postJson($root.'/validate', ['file' => $file])->assertOk()->json('token');
        $url = $this->postJson($root.'/drafts', ['token' => $token])->assertOk()->json('url');
        $course = LearningCourse::query()->where('slug', 'workbook-integration-qa')->sole();
        $this->assertSame('Agile & Scrum', $course->category);
        $this->assertFalse($course->is_published);
        $this->get($url)->assertOk();
        $review = app(CourseDraftReview::class);
        $payload = $review->payload($course);
        $revision = $review->fingerprint($payload);
        $payload['lessons'][0]['learning_outcome'] = 'Contributor prepared this lesson.';
        $body = ['course_payload' => json_encode($payload), 'revision' => $revision, 'finalize' => false];
        $this->postJson($url, [...$body, 'finalize' => true])->assertForbidden();
        $this->postJson($url, [...$body, 'draft_documents' => [[['title' => 'Lesson guide', 'file' => UploadedFile::fake()->create('guide.pdf', 1, 'application/pdf')]]]])->assertOk();
        $this->assertSame('Contributor prepared this lesson.', $course->fresh()->lessons[0]['learning_outcome']);
        $this->assertFalse($course->fresh()->is_published);
        Storage::disk('local')->assertExists($course->resources()->where('kind', 'file')->sole()->file_path);
        $base = '/pmwayadmin/learning/courses/'.$course->id;
        $this->patchJson($base.'/publish')->assertForbidden();
        $this->deleteJson($base)->assertForbidden();
        $this->postJson($root.'/'.$course->id.'/finalize', ['revision' => $revision])->assertForbidden();
        // Numeric route throttles share the authenticated member's bucket. Let the
        // previous import/review window expire so this tests authorization, not throttling.
        $this->travel(61)->seconds();
        $this->postJson($base.'/questions/import', ['publish_all' => true])->assertForbidden();
        $this->getJson($base.'/reviews')->assertForbidden();
        $published = LearningCourse::query()->where('is_published', true)->firstOrFail();
        $publishedPath = '/pmwayadmin/learning/courses/'.$published->id;
        $this->getJson($publishedPath.'/edit')->assertForbidden();
        $this->putJson($publishedPath, ['is_published' => false])->assertForbidden();
        $this->postJson($publishedPath.'/editor-media')->assertForbidden();
        $this->deleteJson($publishedPath)->assertForbidden();
        $this->actingAs($this->admin())->get('/pmwayadmin/staff-access')->assertOk();
        $this->patch($base.'/publish')->assertRedirect();
        $this->assertTrue($course->fresh()->is_published);
    }

    public function test_individual_staff_creation_reassignment_revocation_and_escalation_protection(): void
    {
        $full = $this->admin();
        $role = $this->contributor();
        $this->actingAs($full)->post('/pmwayadmin/staff-users', ['name' => 'New Contributor', 'email' => 'contributor@example.test', 'password' => 'StrongPass123!', 'password_confirmation' => 'StrongPass123!', 'admin_role_id' => $role->id])->assertRedirect()->assertSessionHasNoErrors();
        $staff = User::query()->where('email', 'contributor@example.test')->sole();
        $this->assertTrue($staff->is_admin);
        $this->assertTrue(Hash::check('StrongPass123!', $staff->password));
        $this->assertEquals($role->id, $staff->admin_role_id);
        $this->actingAs($staff)->postJson('/pmwayadmin/master-data/roles', ['name' => 'Elevate', 'permissions' => ['staff.manage']])->assertForbidden();
        $manager = $this->admin(AdminRole::create(['name' => 'Course Manager', 'level' => 50, 'permissions' => ['staff.view', 'staff.assign', 'staff.edit_all', 'roles.view', 'roles.create', 'access.view', 'access.manage', 'courses.view', 'courses.create', 'courses.edit_all', 'courses.upload', 'courses.export']]));
        $this->actingAs($manager)->postJson('/pmwayadmin/master-data/roles', ['name' => 'Unauthorized', 'permissions' => ['ai_workspace.manage']])->assertUnprocessable();
        $this->postJson('/pmwayadmin/master-data/roles', ['name' => 'Unauthorized', 'permissions' => ['staff.manage']])->assertUnprocessable();
        $this->putJson('/pmwayadmin/staff-users/'.$full->id, ['admin_role_id' => $role->id, 'status' => 'disabled'])->assertForbidden();
        $this->putJson('/pmwayadmin/staff-users/'.$manager->id, ['admin_role_id' => $role->id, 'status' => 'disabled'])->assertForbidden();
        $this->put('/pmwayadmin/staff-users/'.$staff->id, ['admin_role_id' => $role->id, 'status' => 'disabled'])->assertRedirect();
        $this->actingAs($staff->fresh())->getJson('/pmwayadmin/learning/courses')->assertForbidden();
        $this->actingAs($full)->put('/pmwayadmin/staff-access/roles/'.$role->id, ['permissions' => []])->assertRedirect();
        $this->put('/pmwayadmin/staff-users/'.$staff->id, ['admin_role_id' => $role->id, 'status' => 'active'])->assertRedirect();
        $this->actingAs($staff->fresh())->getJson('/pmwayadmin/learning/courses')->assertForbidden();
        $this->actingAs($full)->get('/pmwayadmin/learning/courses')->assertOk();
    }

    public function test_role_catalogue_permissions_and_staff_users_are_separate(): void
    {
        $full = $this->admin();
        $this->actingAs($full)->get('/pmwayadmin/master-data/roles')->assertOk()->assertInertia(fn (Assert $page) => $page->component('admin/StaffRoles'));
        $this->post('/pmwayadmin/master-data/roles', ['name' => 'Read only learning'])->assertRedirect()->assertSessionHasNoErrors();
        $role = AdminRole::query()->where('name', 'Read only learning')->sole();
        $this->assertSame([], $role->permissions);
        $this->putJson('/pmwayadmin/staff-access/roles/'.$role->id, ['permissions' => ['courses.delete']])->assertUnprocessable();
        $this->put('/pmwayadmin/staff-access/roles/'.$role->id, ['permissions' => ['courses.view']])->assertRedirect()->assertSessionHasNoErrors();
        $this->get('/pmwayadmin/staff-access')->assertOk()->assertInertia(fn (Assert $page) => $page->component('admin/StaffAccess')->missing('staff'));
        $this->get('/pmwayadmin/staff-users')->assertOk()->assertInertia(fn (Assert $page) => $page->component('admin/StaffUsers')->has('staff.data', 1));
        $reader = $this->admin($role->fresh());
        $this->actingAs($reader)->get('/pmwayadmin/learning/courses')->assertOk();
        $this->getJson('/pmwayadmin/learning/courses/create')->assertForbidden();
        $this->getJson('/pmwayadmin/learning/courses/import')->assertForbidden();
        $this->postJson('/pmwayadmin/learning/courses', [])->assertForbidden();
        $this->getJson('/pmwayadmin/master-data/roles')->assertForbidden();
        $this->getJson('/pmwayadmin/staff-users')->assertForbidden();
    }

    public function test_edit_own_is_scoped_to_server_recorded_course_owner(): void
    {
        $role = AdminRole::create(['name' => 'Own drafts only', 'permissions' => ['courses.view', 'courses.create', 'courses.edit_own', 'courses.upload']]);
        $staff = $this->admin($role);
        $other = $this->admin();
        $source = LearningCourse::query()->firstOrFail();
        $own = $source->replicate();
        $own->forceFill(['slug' => 'staff-owned-draft', 'created_by' => $staff->id, 'is_published' => false])->save();
        $foreign = $source->replicate();
        $foreign->forceFill(['slug' => 'other-owned-draft', 'created_by' => $other->id, 'is_published' => false])->save();
        $legacy = $source->replicate();
        $legacy->forceFill(['slug' => 'unattributed-draft', 'created_by' => null, 'is_published' => false])->save();
        $this->actingAs($staff)->get('/pmwayadmin/learning/courses/'.$own->id.'/edit')->assertOk();
        foreach ([$foreign, $legacy] as $record) {
            $url = '/pmwayadmin/learning/courses/'.$record->id;
            $this->getJson($url.'/edit')->assertForbidden();
            $this->putJson($url, ['created_by' => $staff->id])->assertForbidden();
            $this->postJson($url.'/editor-media', [])->assertForbidden();
        }
        $this->patchJson('/pmwayadmin/learning/courses/'.$own->id.'/publish')->assertForbidden();
        $this->deleteJson('/pmwayadmin/learning/courses/'.$own->id)->assertForbidden();
    }

    public function test_view_does_not_grant_mutation_in_other_modules(): void
    {
        $role = AdminRole::create(['name' => 'Website reader', 'permissions' => ['master.view', 'events.view', 'ai_workspace.view']]);
        $staff = $this->admin($role);
        $this->actingAs($staff)->get('/pmwayadmin/master-data')->assertOk();
        $this->postJson('/pmwayadmin/master-data', [])->assertForbidden();
        $this->postJson('/pmwayadmin/events', [])->assertForbidden();
        $this->postJson('/pmwayadmin/ai/workspace/credentials', [])->assertForbidden();
        $this->deleteJson('/pmwayadmin/ai/workspace/credentials/1')->assertForbidden();
    }

    public function test_system_admin_is_automatic_and_protected_and_role_levels_are_enforced(): void
    {
        $full = $this->admin();
        $system = AdminRole::query()->where('is_system', true)->sole();
        $this->assertSame('Admin', $system->name);
        $this->assertSame([], $system->permissions);
        $this->assertTrue(StaffAccess::unrestricted($full));
        $this->actingAs($full)->get('/pmwayadmin/master-data/roles')->assertOk();
        $this->patchJson('/pmwayadmin/master-data/roles/'.$system->id, ['name' => 'Renamed', 'level' => 99])->assertForbidden();
        $this->deleteJson('/pmwayadmin/master-data/roles/'.$system->id)->assertForbidden();
        $this->putJson('/pmwayadmin/staff-access/roles/'.$system->id, ['permissions' => []])->assertForbidden();
        $this->postJson('/pmwayadmin/master-data/roles', ['name' => 'aDmIn', 'level' => 1])->assertUnprocessable();
        $this->postJson('/pmwayadmin/master-data/roles', ['name' => 'Invalid system role', 'level' => 100])->assertUnprocessable();
        $grants = ['roles.view', 'roles.create', 'roles.edit_all', 'roles.delete', 'access.view', 'access.manage', 'staff.view', 'staff.create', 'staff.assign', 'staff.edit_all', 'courses.view'];
        $managerRole = AdminRole::create(['name' => 'Manager', 'level' => 50, 'permissions' => $grants]);
        $manager = $this->admin($managerRole);
        $peerRole = AdminRole::create(['name' => 'Peer', 'level' => 50, 'permissions' => ['courses.view']]);
        $peer = $this->admin($peerRole);
        $lower = AdminRole::create(['name' => 'Lower', 'level' => 10, 'permissions' => ['courses.view']]);
        $lowerUser = $this->admin($lower);
        $this->actingAs($manager)->patchJson('/pmwayadmin/master-data/roles/'.$peerRole->id, ['name' => 'Peer changed', 'level' => 10])->assertForbidden();
        $this->deleteJson('/pmwayadmin/master-data/roles/'.$peerRole->id)->assertForbidden();
        $this->putJson('/pmwayadmin/staff-access/roles/'.$peerRole->id, ['permissions' => []])->assertForbidden();
        $this->putJson('/pmwayadmin/staff-users/'.$peer->id, ['admin_role_id' => $lower->id, 'status' => 'disabled'])->assertForbidden();
        $this->putJson('/pmwayadmin/staff-users/'.$full->id, ['admin_role_id' => $lower->id, 'status' => 'disabled'])->assertForbidden();
        $this->putJson('/pmwayadmin/staff-users/'.$lowerUser->id, ['admin_role_id' => $system->id, 'status' => 'active'])->assertForbidden();
        $this->patchJson('/pmwayadmin/master-data/roles/'.$lower->id, ['name' => 'Elevated', 'level' => 50])->assertForbidden();
        $this->putJson('/pmwayadmin/staff-access/roles/'.$lower->id, ['permissions' => ['courses.view', 'courses.publish']])->assertForbidden();
        $this->deleteJson('/pmwayadmin/master-data/roles/'.$lower->id)->assertUnprocessable();
        $this->patch('/pmwayadmin/master-data/roles/'.$lower->id, ['name' => 'Lower renamed', 'level' => 20])->assertRedirect()->assertSessionHasNoErrors();
        $this->assertSame(20, $lower->fresh()->level);
        $empty = AdminRole::create(['name' => 'Unused', 'level' => 1, 'permissions' => []]);
        $this->delete('/pmwayadmin/master-data/roles/'.$empty->id)->assertRedirect()->assertSessionHasNoErrors();
        $this->assertDatabaseMissing('admin_roles', ['id' => $empty->id]);
    }

    public function test_admin_can_create_another_admin_with_eight_character_password(): void
    {
        $full = $this->admin();
        $system = AdminRole::query()->where('is_system', true)->sole();
        $body = ['name' => 'Another Admin', 'email' => 'second-admin@example.test', 'password' => 'abcd12!x', 'password_confirmation' => 'abcd12!x', 'admin_role_id' => $system->id];
        $this->actingAs($full)->postJson('/pmwayadmin/staff-users', [...$body, 'password' => 'abcdef12', 'password_confirmation' => 'abcdef12'])->assertUnprocessable();
        $this->post('/pmwayadmin/staff-users', $body)->assertRedirect()->assertSessionHasNoErrors();
        $new = User::query()->where('email', $body['email'])->sole();
        $this->assertTrue(Hash::check($body['password'], $new->password));
        $this->assertTrue(StaffAccess::unrestricted($new));
        $this->actingAs($new)->get('/pmwayadmin/staff-access')->assertOk();
    }

    public function test_course_and_pmp_settings_are_grouped_without_granting_global_ai_workspace(): void
    {
        $modules = StaffAccess::modules();
        foreach (['course_catalog', 'course_reviews', 'course_ai', 'pmp_ai', 'pmp_public'] as $key) {
            $this->assertArrayNotHasKey($key, $modules);
        }
        $map = config('admin-access.routes');
        foreach (['admin.learning-courses.catalog-settings', 'admin.learning-courses.reviews', 'admin.ai.course-assistant-settings.index'] as $key) {
            $this->assertSame('courses.manage', $map[$key]);
        }
        foreach (['admin.pmp-public.edit', 'admin.ai.pmp-settings.index'] as $key) {
            $this->assertSame('pmp_bank.manage', $map[$key]);
        }
        $role = AdminRole::create(['name' => 'Course settings manager', 'level' => 20, 'permissions' => ['courses.view', 'courses.manage']]);
        $staff = $this->admin($role);
        $this->actingAs($staff)->get('/pmwayadmin/learning/courses/catalog-settings')->assertOk();
        $this->getJson('/pmwayadmin/ai/workspace/keys')->assertForbidden();
        $this->postJson('/pmwayadmin/learning/courses', [])->assertForbidden();
    }

    public function test_grouped_matrix_contains_each_real_permission_exactly_once(): void
    {
        $rows = StaffAccess::matrixModules();
        $keys = [];
        foreach ($rows as $row) {
            foreach ($row['grants'] as $grants) {
                array_push($keys, ...$grants);
            }
        }
        $this->assertEqualsCanonicalizing(StaffAccess::assignable(), $keys);
        $this->assertCount(count(array_unique($keys)), $keys);
        $this->assertArrayNotHasKey('ai_usage', $rows);
        $this->assertArrayNotHasKey('editorial', $rows);
        $this->assertContains('editorial.view', $rows['ai_management']['grants']['view']);
        $this->assertContains('editorial.publish', $rows['ai_management']['grants']['publish']);
        // Phase 3 keeps financial visibility and operational settings separate.
        $this->assertCount(21, $rows);
        $this->assertSame(['view' => ['billing_payments.view']], $rows['billing_payments']['grants']);
        $this->assertSame(['view' => ['membership_settings.view'], 'manage' => ['membership_settings.manage']], $rows['membership_settings']['grants']);
        $this->assertSame(['view'], array_keys($rows['audit']['grants']));
        $this->assertArrayNotHasKey('public_pages', $rows);
        $this->assertEqualsCanonicalizing(['ai_workspace.manage', 'ai_usage.manage', 'ai_credits.manage'], $rows['ai_management']['grants']['manage']);
        $this->assertSame(['moderation.delete'], $rows['community']['grants']['delete']);
        $this->assertSame(['courses.publish'], $rows['courses']['grants']['publish']);
        $this->assertSame(['dashboard.view'], $rows['dashboard']['grants']['view']);
        $this->assertArrayNotHasKey('delete', $rows['dashboard']['grants']);
        $role = AdminRole::create(['name' => 'Existing partial website editor', 'level' => 10, 'permissions' => ['homepage.view', 'homepage.edit_all']]);
        $this->actingAs($this->admin())->get('/pmwayadmin/staff-access')->assertOk()->assertInertia(fn (Assert $page) => $page
            ->component('admin/StaffAccess')->has('modules.website.grants.view', 7));
        $this->assertSame(['homepage.view', 'homepage.edit_all'], $role->fresh()->permissions);
    }

    public function test_moderation_permission_upgrade_preserves_previously_granted_archive_access(): void
    {
        $manager = AdminRole::create(['name' => 'Legacy moderation manager', 'permissions' => ['moderation.view', 'moderation.manage']]);
        $reader = AdminRole::create(['name' => 'Legacy moderation reader', 'permissions' => ['moderation.view']]);
        $migration = require database_path('migrations/2026_12_14_230000_preserve_moderation_delete_access.php');
        $migration->up();
        $migration->up();
        $this->assertSame(['moderation.view', 'moderation.manage', 'moderation.delete'], $manager->fresh()->permissions);
        $this->assertSame(['moderation.view'], $reader->fresh()->permissions);
    }

    public function test_report_archive_is_independent_from_moderation_manage(): void
    {
        Queue::fake();
        config(['community.engagement_stats_reads' => false, 'community.engagement_stats_writes' => false, 'community.engagement_write_gate' => false]);
        $author = User::factory()->create(['onboarding_step' => 3]);
        $reporter = User::factory()->create(['onboarding_step' => 3]);
        $post = Post::create(['author_id' => $author->id, 'body' => 'Reported post', 'status' => 'published', 'visibility' => 'public', 'published_at' => now()]);
        $this->actingAs($reporter)->postJson('/posts/'.$post->id.'/report', ['reason' => 'spam'])->assertCreated();
        $report = DB::table('post_reports')->where('post_id', $post->id)->value('id');
        $manage = $this->admin(AdminRole::create(['name' => 'Report review only', 'level' => 10, 'permissions' => ['moderation.view', 'moderation.manage']]));
        $archive = $this->admin(AdminRole::create(['name' => 'Report archive only', 'level' => 10, 'permissions' => ['moderation.view', 'moderation.delete']]));
        foreach (['approve_report', 'reject', 'delete'] as $decision) {
            $this->actingAs($manage)->patchJson('/pmwayadmin/post-reports/'.$report, ['decision' => $decision, 'decision_reason' => 'Report confirmed.'])->assertForbidden();
        }
        $this->actingAs($archive)->patchJson('/pmwayadmin/post-reports/'.$report, ['decision' => 'dismiss_report', 'decision_reason' => 'Report dismissed.'])->assertForbidden();
        $this->patch('/pmwayadmin/post-reports/'.$report, ['decision' => 'approve_report', 'decision_reason' => 'Report confirmed.'])->assertRedirect()->assertSessionHasNoErrors();
        $this->assertSoftDeleted('posts', ['id' => $post->id]);
        $this->assertDatabaseHas('post_reports', ['id' => $report, 'status' => 'deleted']);
    }
}
