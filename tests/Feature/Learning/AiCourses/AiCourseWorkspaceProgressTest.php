<?php

namespace Tests\Feature\Learning\AiCourses;

use App\Models\AiCourseJob;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Inertia\Testing\AssertableInertia as Assert;
use Tests\TestCase;

final class AiCourseWorkspaceProgressTest extends TestCase
{
    use AiCourseTestSupport;
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->setUpAiCourses();
    }

    public function test_steps_follow_completed_work_not_the_requested_url_or_last_viewed_tab(): void
    {
        $draft = $this->createDraft($this->admin());
        $path = "/pmwayadmin/learning/ai-courses/{$draft->id}";
        $draft->forceFill(['step' => 5])->save(); // Saved by an old client that visited a future tab.
        $this->get($path)->assertInertia(fn (Assert $page) => $page->where('step', 2)->where('draft.progress.maxStep', 2));
        $this->get($path.'/5')->assertRedirect($path.'/2')->assertSessionHas('warning');
        $this->get($path.'/1')->assertOk();
        $this->assertSame(5, $draft->refresh()->step, 'GET requests must not alter a draft.');

        $this->post($path.'/lessons')->assertSessionHasNoErrors();
        $lesson = $draft->lessons()->sole();
        $this->get($path.'/3')->assertRedirect($path.'/2');
        $this->post($path.'/checks')->assertSessionHasErrors('draft');
        $this->put($path."/lessons/{$lesson->id}/content", $this->contentPayload())->assertSessionHasErrors('draft');
        $this->assertNull($draft->refresh()->qa);

        $this->put($path."/lessons/{$lesson->id}", ['title' => 'Identify risks', 'module' => 'Risk', 'outcome' => 'Record a risk', 'minutes' => 5])->assertSessionHasNoErrors();
        $this->get($path.'/3')->assertInertia(fn (Assert $page) => $page->where('draft.progress.maxStep', 3));
        $this->get($path.'/4')->assertRedirect($path.'/3');
        $this->put($path."/lessons/{$lesson->id}/content", $this->contentPayload())->assertSessionHasNoErrors();
        $this->post($path."/lessons/{$lesson->id}/review")->assertSessionHasErrors('draft');
        $this->assertNull($lesson->refresh()->reviewed_at);
        $this->post($path.'/checks')->assertSessionHasNoErrors();
        $this->get($path.'/4')->assertInertia(fn (Assert $page) => $page->where('draft.progress.maxStep', 4));
        $this->assertSame('lessons', $draft->refresh()->stage, 'Finishing checks must not automatically queue a course for review.');
        $this->get($path.'/5')->assertRedirect($path.'/4');
        $this->post($path.'/submit')->assertSessionHasNoErrors();
        $this->post($path."/lessons/{$lesson->id}/review")->assertSessionHasNoErrors();
        $this->post($path.'/approve', ['confirm_facts' => true, 'confirm_learner' => true])->assertSessionHasNoErrors();
        $this->get($path.'/5')->assertInertia(fn (Assert $page) => $page->where('step', 5)->where('draft.progress.maxStep', 5));
        $this->get($path.'/2')->assertOk();
        $this->put($path."/lessons/{$lesson->id}/content", $this->contentPayload(['q' => 'Updated quiz question']))->assertSessionHasNoErrors();
        // The structure test runs again on save, so the author stays where the lesson is edited. Approval is still removed.
        $this->get($path.'/5')->assertRedirect($path.'/4');
        $this->assertSame(['in_review', null], [$draft->refresh()->stage, $draft->approved_by]);
        $this->assertNull($lesson->refresh()->reviewed_at);
    }

    public function test_incomplete_brief_and_outline_block_misordered_generation_without_a_provider_call(): void
    {
        $draft = $this->createDraft($this->admin(), ['mode' => 'manual', 'lessons' => [['title' => 'L', 'module' => 'M', 'outcome' => 'O', 'minutes' => 5]]]);
        $path = "/pmwayadmin/learning/ai-courses/{$draft->id}";
        $draft->forceFill(['topic' => ''])->save();
        $this->get($path.'/5')->assertRedirect($path.'/1');
        $this->post($path.'/drafts')->assertSessionHasErrors('draft');
        $this->post($path.'/lessons')->assertSessionHasErrors('draft');
        $this->put($path.'/brief', ['title' => 'Course', 'topic' => 'Risk', 'audience' => 'Students', 'tier' => 'Free', 'level' => 'Foundations', 'blurb' => 'Practice.'])->assertSessionHasNoErrors();
        $this->post($path.'/lessons')->assertSessionHasNoErrors(); // An incomplete second outline row.
        $this->post($path.'/drafts')->assertSessionHasErrors('draft');
        $this->assertSame(0, AiCourseJob::query()->count());
        $this->assertSame([], $this->provider->calls);
    }
}
