<?php

namespace Tests\Feature\Learning\AiCourses;

use App\Domain\Learning\AiCourses\CoursePublisher;
use App\Domain\Learning\AiCourses\CourseReviewWorkflow;
use App\Models\AiCourseDraft;
use App\Models\AiCourseRelease;
use App\Models\LearningCourse;
use App\Services\Learning\CourseDraftReview;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Inertia\Testing\AssertableInertia as Assert;
use Tests\TestCase;

final class AiCourseReviewPublishTest extends TestCase
{
    use AiCourseTestSupport;
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->setUpAiCourses();
    }

    private function base(AiCourseDraft $draft): string
    {
        return "/pmwayadmin/learning/ai-courses/{$draft->id}";
    }

    public function test_structure_check_reports_missing_items_and_goes_stale_after_any_edit(): void
    {
        $admin = $this->admin();
        $draft = $this->createDraft($admin, ['mode' => 'manual', 'lessons' => [['title' => 'Only lesson', 'module' => '', 'outcome' => 'Do it', 'minutes' => 5]]]);
        $this->post($this->base($draft).'/checks')->assertSessionHasErrors(['checks' => 'Checks finished. Review the missing items.']);
        $this->assertSame([['name' => 'Only lesson', 'missing' => ['reading', 'takeaways', 'practice', 'cue card', 'quiz and answer explanation', 'knowledge checks']]], $draft->refresh()->qa['issues']);

        $lesson = $draft->lessons()->sole();
        // A starter flag and case-insensitive duplicate options both fail the check.
        $lesson->forceFill(['content' => ['module' => 'Core', 'blocks' => [['title' => 'T', 'text' => 'X']], 'takeaways' => ['a'], 'prompt' => 'p', 'cue' => ['front' => 'f', 'back' => 'b'],
            'quiz' => ['q' => 'q', 'options' => ['Yes', 'yes', 'No'], 'correct' => 0, 'why' => 'w']], 'starter' => ['question' => 'q', 'reading' => ['X']]])->save();
        $this->post($this->base($draft).'/checks')->assertSessionHasErrors('checks');
        $this->assertSame(['quiz and answer explanation', 'topic-specific reading and quiz', 'knowledge checks'], $draft->refresh()->qa['issues'][0]['missing']);

        $this->put($this->base($draft)."/lessons/{$lesson->id}/content", $this->contentPayload())->assertSessionHasNoErrors();
        $this->assertNull($lesson->refresh()->starter, 'A new quiz question plus changed reading clears the starter flag.');
        $this->post($this->base($draft).'/checks')->assertSessionHas('status', 'Structure checks passed. Human review is still required.');
        $this->get($this->base($draft).'/3')->assertInertia(fn (Assert $page) => $page->where('draft.qa.passing', true)->where('draft.qa.current', true)->where('draft.qa.issues', []));

        $this->put($this->base($draft).'/brief', ['title' => 'Renamed course', 'topic' => 'Risk & Change', 'tier' => 'Free', 'level' => 'Foundations', 'audience' => 'New PMs', 'blurb' => 'Blurb'])->assertSessionHas('status', 'Course brief saved.');
        $this->get($this->base($draft).'/3')->assertInertia(fn (Assert $page) => $page->where('draft.qa.passing', true)->where('draft.qa.current', false)
            ->where('draft.canSubmit', false)->where('draft.submitBlockers', [CourseReviewWorkflow::TEST_REQUIRED]));
    }

    public function test_send_to_review_requires_a_current_explicit_passing_structure_test(): void
    {
        $admin = $this->admin();
        $draft = $this->createDraft($admin, ['mode' => 'manual', 'lessons' => [['title' => 'Only lesson', 'module' => '', 'outcome' => 'Do it', 'minutes' => 5]]]);
        $lesson = $draft->lessons()->sole();
        $this->put($this->base($draft)."/lessons/{$lesson->id}/content", $this->contentPayload())->assertSessionHasNoErrors();
        $content = $lesson->refresh()->content;
        $lesson->forceFill(['content' => [...$content, 'knowledge_checks' => []]])->save();

        $this->post($this->base($draft).'/submit')->assertSessionHasErrors(['draft' => CourseReviewWorkflow::TEST_REQUIRED]);
        $this->assertNull($draft->refresh()->qa, 'Sending to review must not silently run missing tests.');
        $this->post($this->base($draft).'/checks')->assertSessionHasErrors('checks');
        $this->post($this->base($draft).'/submit')->assertSessionHasErrors(['draft' => CourseReviewWorkflow::STRUCTURE_BLOCKER]);
        $this->assertSame(['lessons', false], [$draft->refresh()->stage, $draft->qa['passing']]);
        $this->assertSame(['knowledge checks'], $draft->qa['issues'][0]['missing']);
        $this->get($this->base($draft).'/4')->assertRedirect($this->base($draft).'/3');
        $this->get($this->base($draft).'/3')->assertInertia(fn (Assert $page) => $page->where('draft.canSubmit', false)->where('draft.submitBlockers', [CourseReviewWorkflow::STRUCTURE_BLOCKER]));
    }

    public function test_lesson_content_validation_and_starter_heuristic(): void
    {
        $admin = $this->admin();
        $draft = $this->createDraft($admin, ['mode' => 'manual', 'lessons' => [['title' => 'Only lesson', 'module' => '', 'outcome' => 'Do it', 'minutes' => 5]]]);
        $lesson = $draft->lessons()->sole();
        $message = 'Save a learning outcome and complete the lesson with three distinct quiz options.';
        $this->put($this->base($draft)."/lessons/{$lesson->id}/content", $this->contentPayload(['b' => 'CORRECT ANSWER']))->assertSessionHasErrors(['content' => $message]);
        $this->put($this->base($draft)."/lessons/{$lesson->id}/content", $this->contentPayload(['takeaways' => "\n  \n"]))->assertSessionHasErrors(['content' => $message]);
        $this->put($this->base($draft)."/lessons/{$lesson->id}/content", $this->contentPayload(['blocks' => [['title' => '', 'text' => 'x']]]))->assertSessionHasErrors(['content' => $message]);
        $this->put($this->base($draft)."/lessons/{$lesson->id}/content", $this->contentPayload(['correct' => 3]))->assertSessionHasErrors(['content' => $message]);
        $this->assertNull($lesson->refresh()->content);

        $lesson->forceFill(['starter' => ['question' => 'Which option is correct?', 'reading' => ['Starter text']]])->save();
        // Same question, changed reading: the starter flag stays (prototype heuristic).
        $this->put($this->base($draft)."/lessons/{$lesson->id}/content", $this->contentPayload())->assertSessionHas('status', 'Lesson content saved.');
        $this->assertNotNull($lesson->refresh()->starter);
        $this->assertSame(['Point one', 'Point two'], $lesson->content['takeaways']);
        $this->assertSame('lessons', $draft->refresh()->stage);
    }

    public function test_review_submit_and_approve_require_every_guard(): void
    {
        $admin = $this->admin();
        $draft = $this->createDraft($admin, ['mode' => 'manual', 'lessons' => [['title' => 'One', 'module' => '', 'outcome' => 'O1', 'minutes' => 5], ['title' => 'Two', 'module' => '', 'outcome' => 'O2', 'minutes' => 5]]]);
        [$one, $two] = $draft->lessons()->get()->all();
        $this->put($this->base($draft)."/lessons/{$one->id}/content", $this->contentPayload())->assertSessionHasNoErrors();
        $this->post($this->base($draft).'/submit')->assertSessionHasErrors(['draft' => 'Every lesson needs a learning outcome and saved content.']);
        $this->put($this->base($draft)."/lessons/{$two->id}/content", $this->contentPayload(['q' => 'Second question']))->assertSessionHasNoErrors();
        // Step 3 must be complete before review; individual human reviews happen in step 4.
        $this->post($this->base($draft).'/submit')->assertSessionHasErrors(['draft' => CourseReviewWorkflow::TEST_REQUIRED]);
        $this->assertNull($draft->refresh()->qa);
        $this->post($this->base($draft).'/checks')->assertSessionHasNoErrors();
        $this->post($this->base($draft).'/submit')->assertRedirect(route('admin.ai-courses.workspace', ['draft' => $draft->id, 'step' => 4]));
        $this->assertSame(['in_review', 4, true], [$draft->refresh()->stage, $draft->step, $draft->qa['passing']]);

        $this->post($this->base($draft)."/lessons/{$one->id}/review")->assertSessionHas('status', 'Lesson reviewed.');
        $this->post($this->base($draft).'/approve', ['confirm_facts' => '1', 'confirm_learner' => '1'])->assertSessionHasErrors(['draft']);
        $this->post($this->base($draft)."/lessons/{$two->id}/review");
        $this->post($this->base($draft).'/approve', ['confirm_facts' => '1'])->assertSessionHasErrors(['approve' => 'Confirm both review checks before approving this course.']);
        $this->get($this->base($draft).'/4')->assertInertia(fn (Assert $page) => $page->where('draft.canApprove', true)->where('draft.reviewedCount', 2));
        $this->post($this->base($draft).'/approve', ['confirm_facts' => '1', 'confirm_learner' => '1'])->assertRedirect(route('admin.ai-courses.workspace', ['draft' => $draft->id, 'step' => 5]));
        $draft->refresh();
        $this->assertSame(['approved', $admin->id], [$draft->stage, $draft->approved_by]);
        $this->assertNotNull($draft->confirm_facts_at);
        $this->assertNotNull($draft->confirm_learner_at);
    }

    public function test_edits_that_reset_review_progress_are_reported_with_a_warning(): void
    {
        $admin = $this->admin();
        $draft = $this->reviewedDraft($admin);
        $this->assertSame('in_review', $draft->stage);
        $lesson = $draft->lessons()->first();
        $this->put($this->base($draft)."/lessons/{$lesson->id}", ['title' => 'Renamed', 'module' => 'Core', 'outcome' => 'Outcome 1', 'minutes' => 6])
            ->assertSessionHas('status', 'Lesson outline saved.')
            ->assertSessionHas('warning', 'Saved. This course was In review, so it has moved back to Lessons. Run the checks and send it to review again.');
        $this->assertSame('lessons', $draft->refresh()->stage);
        $this->assertNull($lesson->refresh()->reviewed_at);

        $approved = $this->reviewedDraft($admin);
        $this->post($this->base($approved).'/approve', ['confirm_facts' => '1', 'confirm_learner' => '1']);
        $other = $approved->lessons()->first();
        $this->post($this->base($approved)."/lessons/{$other->id}/review")->assertSessionHas('status', 'Lesson reopened.')
            ->assertSessionHas('warning', fn (string $warning) => str_contains($warning, 'approval was removed'));
        $approved->refresh();
        $this->assertSame(['lessons', null], [$approved->stage, $approved->approved_by]);

        // Unchanged saves keep the stage and show no warning.
        $again = $this->reviewedDraft($admin);
        $lesson = $again->lessons()->first();
        $this->put($this->base($again)."/lessons/{$lesson->id}", ['title' => $lesson->title, 'module' => $lesson->module, 'outcome' => $lesson->outcome, 'minutes' => $lesson->minutes])->assertSessionMissing('warning');
        $this->assertSame('in_review', $again->refresh()->stage);
    }

    public function test_a_lesson_edited_during_review_only_loses_its_own_review_mark(): void
    {
        $admin = $this->admin();
        $draft = $this->reviewedDraft($admin);
        $lesson = $draft->lessons()->first();
        // AI can write takeaways that are together far longer than one of them.
        $long = implode("\n", array_map(fn (int $i): string => $i.str_repeat('a', 700), range(1, 4)));
        $this->put($this->base($draft)."/lessons/{$lesson->id}/content", $this->contentPayload(['takeaways' => $long]))
            ->assertSessionHasNoErrors()->assertSessionMissing('warning');
        $this->assertSame(['in_review', true], [$draft->refresh()->stage, $draft->qa['passing']]);
        $this->assertNull($lesson->refresh()->reviewed_at);
        $this->get($this->base($draft).'/4')->assertInertia(fn (Assert $page) => $page->where('step', 4)->where('draft.canApprove', false));
        $this->post($this->base($draft).'/approve', ['confirm_facts' => '1', 'confirm_learner' => '1'])->assertSessionHasErrors('draft');
        $this->post($this->base($draft)."/lessons/{$lesson->id}/review")->assertSessionHas('status', 'Lesson reviewed.');
        $this->post($this->base($draft).'/approve', ['confirm_facts' => '1', 'confirm_learner' => '1'])->assertSessionHasNoErrors();
    }

    public function test_the_workspace_adds_up_everything_ai_used_for_the_course(): void
    {
        $admin = $this->admin();
        $draft = $this->reviewedDraft($admin);
        $jobs = array_map(fn (): int => DB::table('ai_course_jobs')->insertGetId(['draft_id' => $draft->id, 'step' => 'lessons', 'status' => 'completed', 'created_at' => now(), 'updated_at' => now()]), [1, 2]);
        foreach ([['ai_course_job', $jobs[0], 100, 50, 0.01], ['ai_course_job', $jobs[1], 200, 50, 0.02], ['course_image', $draft->id, 10, 90, 0.05], ['course_image', $draft->id + 999, 5000, 0, 9]] as [$type, $id, $in, $out, $cost]) {
            DB::table('ai_requests')->insert(['request_uuid' => (string) Str::uuid(), 'feature_code' => 'course_lesson_generate', 'subject_type' => $type, 'subject_id' => $id, 'status' => 'completed',
                'model' => 'fixture', 'payload_encrypted' => 'fixture', 'input_tokens' => $in, 'output_tokens' => $out, 'cost_usd' => $cost, 'created_at' => now(), 'updated_at' => now()]);
        }
        $this->get($this->base($draft).'/4')->assertInertia(fn (Assert $page) => $page->where('draft.aiUsage.tokens', 500)->where('draft.aiUsage.cost', 0.08)
            ->where('draft.aiUsage.active', false)->where('draft.aiUsage.parts.0.tokens', 400)->where('draft.aiUsage.parts.2.tokens', 100)->where('draft.aiUsage.parts.3.tokens', 0));
    }

    public function test_outline_rows_can_be_edited_moved_and_removed(): void
    {
        $admin = $this->admin();
        $draft = $this->createDraft($admin, ['mode' => 'manual', 'lessons' => array_map(fn ($i) => ['title' => "L$i", 'module' => '', 'outcome' => "O$i", 'minutes' => 5], range(1, 3))]);
        [$one, $two, $three] = $draft->lessons()->get()->all();
        $this->put($this->base($draft)."/lessons/{$one->id}", ['title' => '', 'module' => 'x', 'outcome' => 'y', 'minutes' => 5])->assertSessionHasErrors(['outline' => 'Enter a title, outcome and 1 to 120 minutes.']);
        $this->post($this->base($draft)."/lessons/{$three->id}/move", ['direction' => 'up'])->assertSessionHas('status', 'Lesson order saved.');
        $this->assertSame(['L1', 'L3', 'L2'], $draft->lessons()->pluck('title')->all());
        $this->post($this->base($draft)."/lessons/{$one->id}/move", ['direction' => 'up'])->assertSessionHasErrors('outline');
        $this->delete($this->base($draft)."/lessons/{$three->id}")->assertSessionHas('status', 'Lesson removed from the draft.');
        $this->assertSame([1, 2], $draft->lessons()->pluck('position')->all());
        $this->delete($this->base($draft)."/lessons/{$one->id}");
        $this->delete($this->base($draft)."/lessons/{$two->id}");
        $this->assertSame('draft', $draft->refresh()->stage);

        $otherDraft = $this->createDraft($admin, ['mode' => 'manual', 'lessons' => [['title' => 'X', 'module' => '', 'outcome' => 'Y', 'minutes' => 5]]]);
        $foreign = $otherDraft->lessons()->sole();
        $this->put($this->base($draft)."/lessons/{$foreign->id}", ['title' => 'Hijack', 'module' => 'x', 'outcome' => 'y', 'minutes' => 5])->assertNotFound();
    }

    public function test_publishing_is_blocked_while_the_free_launch_flag_is_off(): void
    {
        $admin = $this->admin();
        $draft = $this->reviewedDraft($admin);
        $this->post($this->base($draft).'/approve', ['confirm_facts' => '1', 'confirm_learner' => '1']);
        $courses = LearningCourse::withTrashed()->count();
        $this->post($this->base($draft).'/publish')->assertSessionHasErrors(['publish' => CoursePublisher::DISABLED]);
        $this->assertSame($courses, LearningCourse::withTrashed()->count());
        $this->assertNull($draft->refresh()->learning_course_id);
        $this->assertSame(0, AiCourseRelease::query()->count());
        $this->assertSame('approved', $draft->refresh()->stage);
        $this->get($this->base($draft).'/5')->assertInertia(fn (Assert $page) => $page->where('permissions.canPublish', false)->where('permissions.canReview', true));
    }

    public function test_publish_republish_archive_reopen_and_discard_when_the_flag_is_on(): void
    {
        config(['pmwaypoint.ai_courses_publish' => true]);
        $admin = $this->admin();
        $draft = $this->reviewedDraft($admin);
        $this->post($this->base($draft).'/publish')->assertSessionHasErrors(['publish' => 'Only an approved course with every lesson reviewed can be published.']);
        $this->post($this->base($draft).'/approve', ['confirm_facts' => '1', 'confirm_learner' => '1']);
        $this->post($this->base($draft).'/publish')->assertSessionHas('status', 'Published to the course catalogue.');

        $draft->refresh();
        $course = LearningCourse::query()->findOrFail($draft->learning_course_id);
        $this->assertSame(['published', true, 'free', 'Beginner', 'Risk & Change', 'risk-registers-for-new-pms'], [$draft->stage, $course->is_published, $course->access_tier, $course->level, $course->category, $course->slug]);
        $this->assertCount(2, $course->lessons);
        $this->assertSame($draft->lessons()->pluck('uid')->all(), array_column($course->lessons, 'uid'));
        $this->assertSame("Context\nSpecific reading text.", $course->lessons[0]['body']);
        // Scenario → practice_scenario, cue card + lesson quiz → cue_cards, glossary and FAQ → lesson JSON.
        $this->assertSame(['question' => 'A supplier is late. What do you record?', 'answer' => 'Cause, event and impact.'], $course->lessons[0]['practice_scenario']);
        $this->assertSame('Question?', $course->lessons[0]['cue_cards'][0]['question']);
        $this->assertStringContainsString('A. Correct answer', $course->lessons[0]['cue_cards'][1]['answer']);
        $this->assertSame([['term' => 'Risk', 'meaning' => 'An uncertain event.']], $course->lessons[0]['glossary']);
        $this->assertSame([['question' => 'Is an issue a risk?', 'answer' => 'No.']], $course->lessons[0]['faq']);
        $this->assertArrayNotHasKey('knowledge_checks', $course->lessons[0], 'Answers live in the question bank, not the learner lesson JSON.');
        // Knowledge checks → learning_course_questions, linked by lesson uid.
        $questions = DB::table('learning_course_questions')->where('course_id', $course->id)->orderBy('id')->get();
        $this->assertCount(2, $questions);
        $this->assertSame($draft->lessons()->pluck('uid')->all(), $questions->pluck('lesson_uid')->all());
        $this->assertSame(['question', 'single_choice', 'Easy', 'A', 'Core', 'Planned lesson 1', 1], [$questions[0]->kind, $questions[0]->question_type, $questions[0]->difficulty, $questions[0]->correct_option, $questions[0]->section_title, $questions[0]->topic_title, (int) $questions[0]->is_published]);
        $this->assertSame(['A' => 'Cause', 'B' => 'Owner', 'C' => 'Date', 'D' => 'Status'], json_decode($questions[0]->options, true));
        app(CourseDraftReview::class)->verify($course, [...$course->only(['title', 'summary', 'overview', 'category', 'level', 'minutes', 'access_tier', 'objectives', 'outline', 'lessons']),
            'is_published' => true, 'presentation' => $course->presentationData()]);
        // The published course is valid for the course editor (verify above), and an enrolled member can open the lesson with its knowledge check.
        $member = $this->member();
        DB::table('learning_demo_course_enrollments')->insert(['user_id' => $member->id, 'course_slug' => $course->slug, 'created_at' => now(), 'updated_at' => now()]);
        $this->actingAs($member)->get('/learning/courses/'.$course->slug.'/lessons/1')->assertOk()->assertInertia(fn (Assert $page) => $page
            ->where('canRead', true)->has('questions', 1)->where('questions.0.questionType', 'single_choice')->where('lesson.glossary.0.term', 'Risk')
            ->where('lesson.practice_scenario.question', 'A supplier is late. What do you record?')->missing('lesson.practice_scenario.answer'));
        $this->actingAs($admin);
        $this->assertSame([['title' => 'Core', 'topics' => ['Planned lesson 1', 'Planned lesson 2'], 'summary' => 'Outcome 1. Outcome 2.']], $course->outline);
        $v1 = AiCourseRelease::query()->sole();
        $this->assertSame([1, null, 2], [$v1->revision, $v1->archived_at, $v1->lesson_count]);
        $this->assertTrue(DB::table('activity_audit_events')->where('event', 'ai_course_published')->where('subject_id', $v1->id)->exists());
        $this->get('/learning/courses/'.$course->slug)->assertOk();

        // Reopen keeps the release, then republish updates the same course row as v2 and archives v1.
        $this->post($this->base($draft).'/reopen')->assertSessionHas('status', 'Draft reopened. Published versions are unchanged.');
        $this->assertSame('lessons', $draft->refresh()->stage);
        $this->assertTrue(LearningCourse::query()->findOrFail($course->id)->is_published);
        $this->post($this->base($draft).'/checks');
        $this->post($this->base($draft).'/submit');
        $this->post($this->base($draft).'/approve', ['confirm_facts' => '1', 'confirm_learner' => '1'])->assertSessionHasNoErrors();
        $this->post($this->base($draft).'/publish')->assertSessionHasNoErrors();
        $this->assertSame(1, LearningCourse::query()->where('slug', 'like', 'risk-registers%')->count());
        $v2 = AiCourseRelease::query()->where('revision', 2)->sole();
        // Questions that did not change keep their rows, so learners keep their answers.
        $this->assertSame([1, 1], DB::table('learning_course_questions')->where('course_id', $course->id)->orderBy('id')->pluck('is_published')->map(fn ($value) => (int) $value)->all());
        $this->assertSame($course->id, $v2->learning_course_id);
        $this->assertNotNull($v1->refresh()->archived_at);

        $this->get('/pmwayadmin/learning/ai-courses/releases')->assertInertia(fn (Assert $page) => $page->has('releases', 2)
            ->where('releases.0.revision', 2)->where('releases.0.archived', false)->where('releases.0.learnerHref', '/learning/courses/'.$course->slug)
            ->where('releases.1.archived', true)->where('releases.1.learnerHref', null)->where('releases.0.analyticsHref', '/pmwayadmin/learning/ai-courses/analytics?course=release%3A'.$v2->id));
        $this->get('/pmwayadmin/learning/ai-courses/all?stage=published')->assertInertia(fn (Assert $page) => $page->where('drafts.0.hasRelease', true)
            ->where('drafts.0.analyticsHref', '/pmwayadmin/learning/ai-courses/analytics?course=release%3A'.$v2->id)
            ->where('drafts.0.rollup.viewed', 0)->where('builtIn', fn ($builtIn) => collect($builtIn)->doesntContain('id', $course->id)));

        $this->post("/pmwayadmin/learning/ai-courses/releases/{$v2->id}/archive")->assertSessionHas('status', 'Removed from the catalogue. Learner enrolments and progress are kept.');
        $this->assertFalse(LearningCourse::query()->findOrFail($course->id)->is_published);
        $this->post("/pmwayadmin/learning/ai-courses/releases/{$v2->id}/archive")->assertSessionHasErrors('release');
        $this->get('/pmwayadmin/learning/ai-courses/all?stage=archived')->assertInertia(fn (Assert $page) => $page->has('archived', 2));

        $this->delete($this->base($draft))->assertRedirect(route('admin.ai-courses.index'))->assertSessionHas('status', 'Draft discarded.');
        $this->assertSoftDeleted('ai_course_drafts', ['id' => $draft->id]);
        $this->assertSame(2, AiCourseRelease::query()->count());
        $this->assertTrue(DB::table('activity_audit_events')->where('event', 'ai_course_discarded')->where('subject_id', $draft->id)->exists());
        $this->get($this->base($draft).'/1')->assertNotFound();
    }

    public function test_publish_rejects_an_inactive_category(): void
    {
        config(['pmwaypoint.ai_courses_publish' => true]);
        $admin = $this->admin();
        $draft = $this->reviewedDraft($admin);
        $draft->forceFill(['topic' => 'Not a category'])->save();
        $this->post($this->base($draft).'/checks');
        $this->post($this->base($draft).'/approve', ['confirm_facts' => '1', 'confirm_learner' => '1'])->assertSessionHasNoErrors();
        $this->post($this->base($draft).'/publish')->assertSessionHasErrors(['publish' => CoursePublisher::CATEGORY_ERROR]);
        $this->get($this->base($draft).'/5')->assertInertia(fn (Assert $page) => $page->where('draft.category', null)->where('draft.categoriesHref', '/pmwayadmin/master-data?category=course_category'));
        $this->post($this->base($draft).'/publish', ['category' => 'Not a category either'])->assertSessionHasErrors(['publish' => CoursePublisher::CATEGORY_ERROR]);
    }

    public function test_a_free_text_topic_publishes_under_the_category_chosen_at_publish_time(): void
    {
        config(['pmwaypoint.ai_courses_publish' => true]);
        $admin = $this->admin();
        $draft = $this->reviewedDraft($admin);
        $draft->forceFill(['topic' => 'Software Engineering / Backend Development'])->save();
        $this->post($this->base($draft).'/checks');
        $this->post($this->base($draft).'/approve', ['confirm_facts' => '1', 'confirm_learner' => '1'])->assertSessionHasNoErrors();
        $this->post($this->base($draft).'/publish', ['category' => 'Risk & Change'])->assertSessionHasNoErrors()->assertSessionHas('status', 'Published to the course catalogue.');

        $draft->refresh();
        $this->assertSame(['published', 'Risk & Change', 'Software Engineering / Backend Development'], [$draft->stage, $draft->brief['category'], $draft->topic]);
        $this->assertSame('Risk & Change', LearningCourse::query()->findOrFail($draft->learning_course_id)->category);
        $this->get($this->base($draft).'/5')->assertInertia(fn (Assert $page) => $page->where('draft.category', 'Risk & Change'));
    }

    public function test_publish_fits_very_long_brief_text_to_course_library_limits(): void
    {
        config(['pmwaypoint.ai_courses_publish' => true]);
        $admin = $this->admin();
        $draft = $this->reviewedDraft($admin);
        $words = fn (string $word, int $length): string => trim(mb_substr(str_repeat($word.' ', $length), 0, $length));
        $draft->forceFill(['title' => $words('Title', 15000), 'blurb' => $words('Catalogue', 15000), 'audience' => $words('Audience', 15000),
            'brief' => [...$draft->brief, 'goals' => array_map(fn ($i) => "Outcome $i ".$words('apply', 800), range(1, 40))]])->save();
        $draft->lessons()->first()->forceFill(['title' => $words('Lesson', 12000), 'module' => $words('Module', 12000), 'outcome' => $words('Outcome', 15000)])->save();
        $this->post($this->base($draft).'/checks');
        $this->post($this->base($draft).'/approve', ['confirm_facts' => '1', 'confirm_learner' => '1'])->assertSessionHasNoErrors();
        $this->post($this->base($draft).'/publish')->assertSessionHasNoErrors()->assertSessionHas('status', 'Published to the course catalogue.');

        $course = LearningCourse::query()->findOrFail($draft->refresh()->learning_course_id);
        $this->assertLessThanOrEqual(180, mb_strlen($course->title));
        $this->assertStringEndsWith('…', $course->title);
        $this->assertLessThanOrEqual(5000, mb_strlen($course->summary));
        $this->assertLessThanOrEqual(10000, mb_strlen($course->overview));
        $this->assertCount(30, $course->objectives);
        $this->assertLessThanOrEqual(200, mb_strlen($course->lessons[0]['title']));
        // The AI draft keeps the full text.
        $this->assertSame($words('Title', 15000), $draft->title);
        $this->get('/learning/courses/'.$course->slug)->assertOk();
    }
}
