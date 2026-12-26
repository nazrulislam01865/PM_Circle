<?php

namespace Tests\Feature\Learning\AiCourses;

use App\Models\AiCourseDraft;
use App\Support\Admin\StaffAccess;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Inertia\Testing\AssertableInertia as Assert;
use Tests\TestCase;

final class AiCoursePermissionsTest extends TestCase
{
    use AiCourseTestSupport;
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->setUpAiCourses();
    }

    public function test_view_only_staff_can_read_but_every_write_is_forbidden(): void
    {
        $draft = $this->createDraft($this->admin(), ['mode' => 'manual', 'lessons' => [['title' => 'L', 'module' => '', 'outcome' => 'O', 'minutes' => 5]]]);
        $lesson = $draft->lessons()->sole();
        $viewer = $this->admin(['courses.view']);
        $this->actingAs($viewer);
        foreach (['', '/all', '/review', '/releases', '/analytics', '/guide', "/{$draft->id}", "/{$draft->id}/3"] as $path) {
            $this->get('/pmwayadmin/learning/ai-courses'.$path)->assertOk();
        }
        $this->get('/pmwayadmin/learning/ai-courses/all')->assertInertia(fn (Assert $page) => $page->where('permissions', [
            'canCreate' => false, 'canEdit' => false, 'canReview' => false, 'canPublish' => false, 'isAdminView' => false, 'publishEnabled' => false,
        ]));
        $this->get('/pmwayadmin/learning/ai-courses/create')->assertForbidden();
        $base = "/pmwayadmin/learning/ai-courses/{$draft->id}";
        $this->post('/pmwayadmin/learning/ai-courses', $this->brief())->assertForbidden();
        $this->put($base.'/brief', ['title' => 'x'])->assertForbidden();
        $this->post($base.'/outline')->assertForbidden();
        $this->post($base.'/drafts')->assertForbidden();
        $this->post($base.'/lessons')->assertForbidden();
        $this->put($base."/lessons/{$lesson->id}", [])->assertForbidden();
        $this->put($base."/lessons/{$lesson->id}/content", [])->assertForbidden();
        $this->post($base."/lessons/{$lesson->id}/review")->assertForbidden();
        $this->post($base.'/checks')->assertForbidden();
        $this->post($base.'/submit')->assertForbidden();
        $this->post($base.'/approve')->assertForbidden();
        $this->post($base.'/publish')->assertForbidden();
        $this->post($base.'/reopen')->assertForbidden();
        $this->delete($base)->assertForbidden();
        $this->put('/pmwayadmin/learning/ai-courses/settings', ['max_lessons' => 5, 'max_tokens' => 2000, 'retries' => 1])->assertForbidden();
        $this->assertSame(1, AiCourseDraft::query()->count());
        $this->assertNull($draft->refresh()->qa);

        $member = $this->member();
        $this->actingAs($member)->get('/pmwayadmin/learning/ai-courses')->assertForbidden();
    }

    public function test_a_reviewer_can_review_and_approve_but_cannot_create_or_edit(): void
    {
        $admin = $this->admin();
        $draft = $this->createDraft($admin, ['mode' => 'manual', 'lessons' => [['title' => 'L', 'module' => '', 'outcome' => 'O', 'minutes' => 5]]]);
        $lesson = $draft->lessons()->sole();
        $base = "/pmwayadmin/learning/ai-courses/{$draft->id}";
        $this->put($base."/lessons/{$lesson->id}/content", $this->contentPayload());
        $this->post($base.'/checks');
        $this->post($base.'/submit')->assertSessionHasNoErrors();

        $reviewer = $this->admin(['courses.view', 'courses.publish']);
        $this->actingAs($reviewer);
        $this->get($base.'/4')->assertInertia(fn (Assert $page) => $page->where('permissions.canCreate', false)->where('permissions.isAdminView', false)
            ->where('permissions.canReview', true)->where('permissions.canEdit', false));
        $this->post('/pmwayadmin/learning/ai-courses', $this->brief())->assertForbidden();
        $this->put($base.'/brief', ['title' => 'x'])->assertForbidden();
        $this->put($base."/lessons/{$lesson->id}/content", $this->contentPayload())->assertForbidden();
        $this->post($base."/lessons/{$lesson->id}/review")->assertSessionHas('status', 'Lesson reviewed.');
        $this->post($base.'/approve', ['confirm_facts' => '1', 'confirm_learner' => '1'])->assertSessionHasNoErrors();
        $this->assertSame(['approved', $reviewer->id], [$draft->refresh()->stage, $draft->approved_by]);
        // Publishing is a reviewer/publisher permission, but the Free-launch flag still blocks it.
        $this->post($base.'/publish')->assertSessionHasErrors('publish');
        $this->get('/pmwayadmin/learning/ai-courses/analytics?tab=learners')->assertInertia(fn (Assert $page) => $page->where('filters.tab', 'performance')->where('learners', null));
    }

    public function test_edit_own_staff_can_only_change_drafts_they_created(): void
    {
        $owner = $this->admin(['courses.view', 'courses.create', 'courses.edit_own']);
        $mine = $this->createDraft($owner);
        $theirs = $this->createDraft($this->admin());
        $brief = ['title' => 'Updated', 'topic' => 'Risk & Change', 'tier' => 'Plus', 'level' => 'Advanced', 'audience' => 'Leads', 'blurb' => 'Blurb'];
        $this->actingAs($owner)->put("/pmwayadmin/learning/ai-courses/{$mine->id}/brief", $brief)->assertSessionHas('status', 'Course brief saved.');
        $this->assertSame(['Updated', 'Plus'], [$mine->refresh()->title, $mine->tier]);
        $this->post("/pmwayadmin/learning/ai-courses/{$mine->id}/lessons")->assertSessionHasNoErrors();
        $this->put("/pmwayadmin/learning/ai-courses/{$theirs->id}/brief", $brief)->assertForbidden();
        $this->post("/pmwayadmin/learning/ai-courses/{$theirs->id}/lessons")->assertForbidden();
        $this->assertSame('Risk Registers for New PMs', $theirs->refresh()->title);
        $this->get("/pmwayadmin/learning/ai-courses/{$mine->id}")->assertInertia(fn (Assert $page) => $page->where('permissions.canEdit', true));
        $this->get("/pmwayadmin/learning/ai-courses/{$theirs->id}")->assertInertia(fn (Assert $page) => $page->where('permissions.canEdit', false));
        $this->delete("/pmwayadmin/learning/ai-courses/{$mine->id}")->assertForbidden();
    }

    public function test_delegated_staff_navigation_lists_the_new_course_pages(): void
    {
        $titles = fn ($user) => collect(StaffAccess::navigation($user))->where('group', 'Learning')->pluck('title', 'href')->all();
        $viewer = $titles($this->admin(['courses.view']));
        $this->assertSame('All Courses', $viewer['/admin/learning/ai-courses/all']);
        $this->assertSame('Review Queue', $viewer['/admin/learning/ai-courses/review']);
        $this->assertSame('Published & Versions', $viewer['/admin/learning/ai-courses/releases']);
        $this->assertSame('Course Analytics', $viewer['/admin/learning/ai-courses/analytics']);
        $this->assertArrayNotHasKey('/admin/learning/ai-courses/create', $viewer);
        $this->assertSame('Create Course', $titles($this->admin(['courses.view', 'courses.create']))['/admin/learning/ai-courses/create']);
        $this->assertArrayNotHasKey('/admin/learning/ai-courses/all', $titles($this->admin(['daily.view'])));
    }
}
