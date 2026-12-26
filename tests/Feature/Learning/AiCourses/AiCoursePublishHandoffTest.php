<?php

namespace Tests\Feature\Learning\AiCourses;

use App\Domain\Learning\AiCourses\CoursePublisher;
use App\Models\AiCourseRelease;
use App\Models\LearningCourse;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Inertia\Testing\AssertableInertia as Assert;
use Tests\TestCase;

final class AiCoursePublishHandoffTest extends TestCase
{
    use AiCourseTestSupport;
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->setUpAiCourses();
    }

    public function test_only_explicit_review_submission_enters_queue_and_publisher_can_finish_without_creation_rights(): void
    {
        $author = $this->admin(['courses.view', 'courses.create', 'courses.edit_own']);
        $reviewer = $this->admin(['courses.view', 'courses.publish']);
        $draft = $this->createDraft($author, ['topic' => 'An original engineering topic', 'mode' => 'manual', 'lessons' => [
            ['title' => 'Identify a risk', 'outcome' => 'Write a risk entry', 'minutes' => 5, 'module' => 'Core'],
        ]]);
        $base = "/pmwayadmin/learning/ai-courses/{$draft->id}";
        $queue = '/pmwayadmin/learning/ai-courses/review';
        $lesson = $draft->lessons()->sole();

        $this->get($queue)->assertInertia(fn (Assert $page) => $page->has('drafts', 0));
        $this->put("$base/lessons/{$lesson->id}/content", $this->contentPayload())->assertSessionHasNoErrors();
        $this->post("$base/checks")->assertSessionHasNoErrors();
        $this->get($queue)->assertInertia(fn (Assert $page) => $page->has('drafts', 0));

        $this->post("$base/submit")->assertRedirect("$base/4");
        $this->get($queue)->assertInertia(fn (Assert $page) => $page->has('drafts', 1)->where('drafts.0.stage', 'in_review'));
        $this->actingAs($reviewer)->post("$base/lessons/{$lesson->id}/review")->assertSessionHasNoErrors();
        $this->post("$base/approve", ['confirm_facts' => 1, 'confirm_learner' => 1])->assertRedirect("$base/5");
        $this->get($queue)->assertInertia(fn (Assert $page) => $page->has('drafts', 1)->where('drafts.0.stage', 'approved')
            ->where('permissions.canReview', true)->where('permissions.canCreate', false)->where('permissions.publishEnabled', false));
        $this->post("$base/publish")->assertSessionHasErrors(['publish' => CoursePublisher::DISABLED]);
        $this->assertSame(0, AiCourseRelease::query()->count());
        config(['pmwaypoint.ai_courses_publish' => true]);
        $this->get("$base/5")->assertInertia(fn (Assert $page) => $page->where('step', 5)->where('permissions.canPublish', true)
            ->where('permissions.canCreate', false)->where('draft.category', null));
        $this->post("$base/publish", ['category' => 'Not an active category'])->assertSessionHasErrors('publish');
        $this->assertSame('approved', $draft->refresh()->stage);
        $this->from($queue)->post("$base/publish", ['category' => 'Risk & Change'])->assertSessionHasNoErrors()->assertRedirect("$base/5");
        $this->get("$base/5")->assertInertia(fn (Assert $page) => $page->where('draft.stage', 'published')
            ->where('releases.0.revision', 1)->where('releases.0.archived', false));
        $this->get($queue)->assertInertia(fn (Assert $page) => $page->has('drafts', 0));
        $this->assertTrue((bool) LearningCourse::findOrFail($draft->refresh()->learning_course_id)->is_published);
        $this->post("$base/publish", ['category' => 'Risk & Change'])->assertSessionHasErrors('publish');
        $this->assertSame(1, AiCourseRelease::query()->count());
    }

    public function test_publish_revalidates_human_approval_and_current_content(): void
    {
        config(['pmwaypoint.ai_courses_publish' => true]);
        $draft = $this->reviewedDraft($this->admin(), 1);
        $base = "/pmwayadmin/learning/ai-courses/{$draft->id}";
        $this->post("$base/approve", ['confirm_facts' => 1, 'confirm_learner' => 1])->assertSessionHasNoErrors();
        $draft->refresh()->forceFill(['confirm_learner_at' => null])->save();
        $this->post("$base/publish")->assertSessionHasErrors('publish');
        $draft->forceFill(['confirm_learner_at' => now()])->save();
        $draft->lessons()->sole()->forceFill(['outcome' => 'A later, unreviewed change'])->save();
        $this->post("$base/publish")->assertSessionHasErrors('publish');
        $this->assertSame(0, AiCourseRelease::query()->count());
        $this->assertNull($draft->refresh()->learning_course_id);
    }
}
