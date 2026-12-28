<?php

namespace Tests\Feature\Learning\AiCourses;

use App\Models\LearningCourse;
use App\Models\AiCourseDraft;
use App\Services\Learning\CourseLessonProgress;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Inertia\Testing\AssertableInertia as Assert;
use Tests\TestCase;

final class UnifiedCourseCatalogueTest extends TestCase
{
    use AiCourseTestSupport, RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->setUpAiCourses();
    }

    public function test_both_entry_points_show_all_drafts_and_courses_without_merging_duplicate_titles(): void
    {
        $admin = $this->admin();
        $manual = LearningCourse::where('slug', 'agile-scrum-fundamentals')->sole();
        $first = $this->createDraft($admin, ['title' => $manual->title]);
        $this->createDraft($admin, ['title' => $manual->title]);
        foreach (['admin.learning-courses.index', 'admin.ai-courses.index'] as $name) {
            $this->get(route($name, ['search' => $manual->title]))->assertOk()->assertInertia(fn (Assert $p) => $p
                ->where('pagination.total',3)->has('drafts',2)->has('builtIn',1)->where('builtIn.0.id',$manual->id));
        }
        $first->update(['learning_course_id' => $manual->id, 'stage' => 'published']);
        $this->deleteJson(route('admin.learning-courses.destroy', $manual), ['confirmation'=>'DELETE'])->assertConflict();
        $this->patch(route('admin.learning-courses.publish', $manual))->assertSessionHasErrors('course');
        foreach (['admin.learning-courses.index', 'admin.ai-courses.index'] as $name) {
            $this->get(route($name, ['search' => $manual->slug, 'stage' => 'published']))->assertOk()->assertInertia(fn (Assert $p) => $p
                ->where('pagination.total',1)->has('drafts',1)->has('builtIn',0)->where('drafts.0.id',$first->id));
        }
    }

    public function test_archive_and_restore_an_unreleased_draft_without_deleting_or_publishing_it(): void
    {
        $admin = $this->admin();
        $draft = $this->createDraft($admin);
        $viewOnly = $this->admin(['courses'=>['view'=>true]]);
        $archive = route('admin.learning-courses.drafts.archive', $draft);
        $restore = route('admin.learning-courses.drafts.restore', $draft->id);
        $this->actingAs($viewOnly)->patch($archive)->assertForbidden();
        $this->actingAs($admin)->patch($archive)->assertRedirect()->assertSessionHasNoErrors();
        $this->assertNull(AiCourseDraft::find($draft->id));
        $this->assertDatabaseHas('ai_course_drafts',['id'=>$draft->id,'deleted_at'=>null]);
        $this->get(route('admin.learning-courses.index',['stage'=>'archived']))->assertInertia(fn (Assert $p) => $p
            ->where('drafts.0.id',$draft->id)->where('rowActions.draft:'.$draft->id.'.draftArchived',true));
        $this->get(route('admin.ai-courses.workspace', ['draft'=>$draft->id]))->assertNotFound();
        $this->actingAs($viewOnly)->patch($restore)->assertForbidden();
        $this->actingAs($admin)->patch($restore)->assertRedirect()->assertSessionHasNoErrors();
        $this->assertSame($draft->stage,AiCourseDraft::findOrFail($draft->id)->stage);
        $this->assertNull(AiCourseDraft::findOrFail($draft->id)->learning_course_id);
    }

    public function test_archive_preserves_learner_access_progress_and_review_privileges_only_for_existing_members(): void
    {
        $admin=$this->admin(); $member=$this->member(); $other=$this->member();
        $course=LearningCourse::where('slug','agile-scrum-fundamentals')->sole();
        $course->update(['access_tier'=>'free']);
        $this->actingAs($member)->post(route('dashboard.learning.courses.enroll',$course->slug))->assertRedirect();
        $this->actingAs($admin)->get(route('admin.learning-courses.index',['search'=>$course->slug]))
            ->assertInertia(fn(Assert $p)=>$p->where('rowActions.course:'.$course->id.'.delete',null)->where('pagination.total',1));
        $payload = app(\App\Services\Learning\CourseDraftReview::class)->payload($course);
        $this->put(route('admin.learning-courses.update',$course), ['course_payload'=>json_encode($payload)])
            ->assertSessionHasErrors('course');
        $this->assertTrue($course->fresh()->is_published);
        $this->patch(route('admin.learning-courses.archive',$course))->assertRedirect()->assertSessionHasNoErrors();
        $this->assertEmpty(app(\App\Domain\Learning\Queries\DemoCourseCatalog::class)->findPublished($course->slug));
        $this->assertNotNull(app(\App\Domain\Learning\Queries\DemoCourseCatalog::class)->findPublished($course->slug,true,$member->id));
        $this->assertTrue(collect(app(CourseLessonProgress::class)->enrolledCourses($member,'free'))->contains('slug',$course->slug));
        $this->actingAs($member)->get(route('dashboard.learning.courses.show',$course->slug))->assertOk();
        $this->actingAs($other)->get(route('dashboard.learning.courses.show',$course->slug))->assertNotFound();
        $this->post(route('dashboard.learning.courses.enroll',$course->slug))->assertNotFound();
        $this->actingAs($admin)->patch(route('admin.learning-courses.publish',$course))->assertRedirect()->assertSessionHasNoErrors();
        $this->assertNull($course->fresh()->archived_at);
        $this->assertTrue($course->fresh()->is_published);
    }
}
