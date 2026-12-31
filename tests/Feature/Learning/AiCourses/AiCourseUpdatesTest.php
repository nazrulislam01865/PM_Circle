<?php

namespace Tests\Feature\Learning\AiCourses;

use App\Domain\Learning\Versions\NotifyCourseUpdate;
use App\Models\AiCourseDraft;
use App\Models\LearningCourse;
use App\Models\LearningCourseVersion;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Queue;
use Inertia\Testing\AssertableInertia as Assert;
use Tests\Concerns\PublishesCourseUpdates;
use Tests\TestCase;

/** Editing an AI course after it was published. */
final class AiCourseUpdatesTest extends TestCase
{
    use AiCourseTestSupport, PublishesCourseUpdates, RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->setUpAiCourses();
        config(['pmwaypoint.ai_courses_publish' => true]);
    }

    private function base(AiCourseDraft $draft): string
    {
        return "/pmwayadmin/learning/ai-courses/{$draft->id}";
    }

    /** @return array{0: AiCourseDraft, 1: LearningCourse} */
    private function published(int $lessons = 4): array
    {
        $draft = $this->reviewedDraft($this->admin(), $lessons);
        $this->approveAndPublish($draft)->assertSessionHasNoErrors();

        return [$draft->refresh(), LearningCourse::query()->findOrFail($draft->learning_course_id)];
    }

    private function approveAndPublish(AiCourseDraft $draft, array $answers = []): \Illuminate\Testing\TestResponse
    {
        foreach ($draft->lessons()->whereNull('reviewed_at')->get() as $lesson) $this->post($this->base($draft)."/lessons/{$lesson->id}/review")->assertSessionHasNoErrors();
        if ($draft->refresh()->stage !== 'approved') $this->post($this->base($draft).'/approve', ['confirm_facts' => '1', 'confirm_learner' => '1'])->assertSessionHasNoErrors();

        return $this->post($this->base($draft).'/publish', $answers);
    }

    private function join(LearningCourse $course): User
    {
        $member = $this->member();
        DB::table('learning_demo_course_enrollments')->insert(['user_id' => $member->id, 'course_slug' => $course->slug, 'created_at' => now()->subDay(), 'updated_at' => now()]);

        return $member;
    }

    public function test_a_published_course_is_edited_directly_and_only_the_changed_lesson_needs_approval(): void
    {
        Queue::fake();
        [$draft, $course] = $this->published();
        $member = $this->join($course);
        $this->get($this->base($draft).'/4')->assertInertia(fn (Assert $page) => $page->where('draft.stage', 'published')->where('draft.update.version', 1)->where('draft.update.total', 0)->where('draft.update.live', true));
        $lesson = $draft->lessons()->first();
        $this->put($this->base($draft)."/lessons/{$lesson->id}/content", $this->contentPayload(['q' => 'Question for '.$lesson->title, 'blocks' => [['title' => 'Context', 'text' => 'Specific reading text.'],
            ['title' => 'Owners', 'text' => 'Every entry names one person who watches the risk and acts when its trigger appears on the project board.']]]))->assertSessionHasNoErrors();
        $this->assertSame('in_review', $draft->refresh()->stage);
        $this->assertSame(1, $draft->lessons()->whereNull('reviewed_at')->count());
        $this->assertStringNotContainsString('trigger appears', json_encode($course->fresh()->lessons));
        $this->get($this->base($draft).'/4')->assertInertia(fn (Assert $page) => $page->where('draft.update.total', 1)->where('draft.update.lessons.0.kind', 'updated')->where('draft.update.lessons.0.newSections', ['Owners'])->where('draft.update.notifyDefault', true)->where('draft.update.limits.applies', true));

        $this->provider->queue[] = ['same_subject' => true, 'reason' => 'Same.', 'goals' => array_map(fn (int $i): array => ['number' => $i, 'covered' => true], [1, 2, 3])];
        $this->approveAndPublish($draft, ['note' => 'Who owns a risk.', 'notify' => true])->assertSessionHasNoErrors();
        $this->assertStringContainsString('trigger appears', json_encode($course->fresh()->lessons));
        Queue::assertPushed(NotifyCourseUpdate::class, 1);
        $this->assertSame([1, 2], LearningCourseVersion::query()->where('course_id', $course->id)->orderBy('version')->pluck('version')->all());
        $this->actingAs($member)->get("/learning/courses/{$course->slug}/lessons/1")->assertInertia(fn (Assert $page) => $page->where('update.badge.kind', 'updated')->where('update.badge.newSections', ['Owners']));
    }

    public function test_an_edit_can_be_discarded_and_an_earlier_version_brought_back(): void
    {
        [$draft, $course] = $this->published();
        $lesson = $draft->lessons()->first();
        $original = $lesson->content;
        $change = fn (string $text) => $this->put($this->base($draft)."/lessons/{$lesson->id}/content", $this->contentPayload(['q' => 'Question for '.$lesson->title, 'blocks' => [['title' => 'Context', 'text' => $text]]]))->assertSessionHasNoErrors();
        $change('A change that nobody wants to keep in the end.');
        $this->post($this->base($draft).'/changes/discard')->assertSessionHasNoErrors();
        $this->assertSame('published', $draft->refresh()->stage);
        $this->assertSame($original, $lesson->fresh()->content);
        $this->get($this->base($draft).'/4')->assertInertia(fn (Assert $page) => $page->where('draft.update.total', 0)->where('draft.progress.maxStep', 5));

        $change('Second version of the reading, with other words for everyone to compare.');
        $this->approveAndPublish($draft)->assertSessionHasNoErrors();
        $this->get("/pmwayadmin/learning/courses/{$course->id}/history?version=1")->assertInertia(fn (Assert $page) => $page->has('versions', 2)->where('open.lessons.0.sections.0.body', 'Specific reading text.'));
        $this->post("/pmwayadmin/learning/courses/{$course->id}/history/1/restore")->assertRedirect(route('admin.ai-courses.workspace', ['draft' => $draft->id, 'step' => 4]));
        $this->assertSame($original, $lesson->fresh()->content);
        $this->assertStringContainsString('Second version', json_encode($course->fresh()->lessons));
        $this->approveAndPublish($draft)->assertSessionHasNoErrors();
        $this->assertStringNotContainsString('Second version', json_encode($course->fresh()->lessons));
        $this->assertSame(3, (int) LearningCourseVersion::query()->where('course_id', $course->id)->max('version'));
    }

    public function test_library_edits_survive_the_next_ai_update_and_a_clash_needs_a_choice(): void
    {
        [$draft, $course] = $this->published(2);
        $library = function (string $overview) use ($course): void {
            $now = $course->fresh();
            $this->put("/pmwayadmin/learning/courses/{$course->id}", [...$now->only(['title', 'summary', 'category', 'level', 'minutes', 'access_tier', 'objectives', 'outline', 'lessons', 'sort_order']),
                'overview' => $overview, 'is_published' => true, 'presentation' => $now->presentationData()])->assertSessionHasNoErrors();
            $this->publishCourseUpdate($course)->assertSessionHasNoErrors();
        };
        $library('Overview written in the Course library.');
        $lesson = $draft->lessons()->first();
        $edit = fn (string $text) => $this->put($this->base($draft)."/lessons/{$lesson->id}/content", $this->contentPayload(['q' => 'Question for '.$lesson->title, 'blocks' => [['title' => 'Context', 'text' => $text]]]))->assertSessionHasNoErrors();
        $edit('Specific reading text, now a little longer.');
        $this->get($this->base($draft).'/4')->assertInertia(fn (Assert $page) => $page->where('draft.update.libraryConflicts', [])->has('draft.update.libraryKept', 1)->where('draft.update.total', 1));
        $this->approveAndPublish($draft)->assertSessionHasNoErrors();
        $this->assertSame('Overview written in the Course library.', $course->fresh()->overview);
        $this->assertStringContainsString('now a little longer', json_encode($course->fresh()->lessons));

        // The same lesson changed in both places.
        $now = $course->fresh();
        $lessons = $now->lessons;
        $lessons[0]['learning_outcome'] = 'Outcome from the library';
        $this->put("/pmwayadmin/learning/courses/{$course->id}", [...$now->only(['title', 'summary', 'overview', 'category', 'level', 'minutes', 'access_tier', 'objectives', 'outline', 'sort_order']), 'lessons' => $lessons, 'is_published' => true, 'presentation' => $now->presentationData()])->assertSessionHasNoErrors();
        $this->publishCourseUpdate($course)->assertSessionHasNoErrors();
        $this->put($this->base($draft)."/lessons/{$lesson->id}", ['title' => $lesson->title, 'module' => $lesson->module, 'outcome' => 'Outcome from the workspace', 'minutes' => $lesson->minutes])->assertSessionHasNoErrors();
        $this->approveAndPublish($draft)->assertSessionHasErrors('library');
        $this->assertSame('Outcome from the library', $course->fresh()->lessons[0]['learning_outcome']);
        $this->approveAndPublish($draft, ['library' => 'replace'])->assertSessionHasNoErrors();
        $this->assertSame('Outcome from the workspace', $course->fresh()->lessons[0]['learning_outcome']);
    }

    public function test_the_brief_of_a_joined_course_keeps_its_name_level_and_plan(): void
    {
        [$draft, $course] = $this->published(2);
        $this->join($course);
        $this->actingAs($this->admin(['courses.view', 'courses.edit_all', 'courses.publish']));
        $this->put($this->base($draft).'/brief', ['title' => 'Cooking at home', 'topic' => $draft->topic, 'tier' => 'Premium', 'level' => 'Advanced', 'audience' => $draft->audience, 'blurb' => 'A reworded description.'])->assertSessionHasNoErrors();
        $this->assertSame([$course->title, $draft->tier, $draft->level, 'A reworded description.'], array_values($draft->fresh()->only(['title', 'tier', 'level', 'blurb'])));
    }

    public function test_changes_can_be_saved_as_a_new_course(): void
    {
        [$draft, $course] = $this->published(2);
        $this->join($course);
        $lesson = $draft->lessons()->first();
        $this->put($this->base($draft)."/lessons/{$lesson->id}/content", $this->contentPayload(['blocks' => [['title' => 'Cooking', 'text' => 'Warm the oil slowly and stir in the spices, onions and garlic until the pan smells wonderful.']]]))->assertSessionHasNoErrors();
        $this->provider->queue[] = ['same_subject' => false, 'reason' => 'It teaches cooking.', 'goals' => []];
        $this->approveAndPublish($draft)->assertSessionHasErrors(['limits', 'copy']);
        $this->assertSame('approved', $draft->refresh()->stage);
        $this->post($this->base($draft).'/new-course')->assertSessionHasNoErrors();
        $copy = AiCourseDraft::query()->latest('id')->firstOrFail();
        $this->assertNotSame($draft->id, $copy->id);
        $this->assertNull($copy->learning_course_id);
        $this->assertStringContainsString('stir in the spices', json_encode($copy->lessons()->first()->content));
        $this->assertSame('published', $draft->refresh()->stage);
        $this->assertStringNotContainsString('stir in the spices', json_encode($draft->lessons()->first()->content));
        $this->get($this->base($copy).'/3')->assertOk()->assertInertia(fn (Assert $page) => $page->where('draft.update', null));
    }
}
