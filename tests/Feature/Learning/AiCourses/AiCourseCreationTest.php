<?php

namespace Tests\Feature\Learning\AiCourses;

use App\Models\AiCourseDraft;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Inertia\Testing\AssertableInertia as Assert;
use Tests\TestCase;

final class AiCourseCreationTest extends TestCase
{
    use AiCourseTestSupport;
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->setUpAiCourses();
    }

    public function test_ai_mode_creates_a_draft_with_the_saved_brief_and_opens_step_two(): void
    {
        $admin = $this->admin();
        $response = $this->actingAs($admin)->post('/pmwayadmin/learning/ai-courses', $this->brief());
        $draft = AiCourseDraft::query()->sole();
        $response->assertRedirect(route('admin.ai-courses.workspace', ['draft' => $draft->id, 'step' => 2]))->assertSessionHas('status', 'Course draft created.');
        $this->assertSame('draft', $draft->stage);
        $this->assertSame(2, $draft->step);
        $this->assertSame($admin->id, $draft->created_by);
        $this->assertSame(['Identify project risks', 'Write a risk register entry', 'Prioritise risks by impact'], $draft->brief['goals']);
        $this->assertEquals(['count' => 4, 'minutes' => 7, 'mode' => 'ai'], array_intersect_key($draft->brief, array_flip(['count', 'minutes', 'mode'])));
        $this->assertSame(0, $draft->lessons()->count());

        $this->get("/pmwayadmin/learning/ai-courses/{$draft->id}/2")->assertOk()->assertInertia(fn (Assert $page) => $page
            ->component('admin/ai-courses/Workspace')
            ->where('step', 2)
            ->where('draft.stage', 'draft')->where('draft.stageLabel', 'Draft')->where('draft.briefComplete', true)
            ->where('draft.brief.language', 'English')->where('draft.latestJob', null)
            ->where('permissions.canCreate', true)->where('permissions.canPublish', false)->where('permissions.publishEnabled', false)
            ->where('settings.maxLessons', 20)
            ->where('connection.status', 'Not tested')
            ->has('options.topics')
            ->where('flash.status', 'Course draft created.')->where('flash.warning', null));
    }

    public function test_manual_mode_keeps_the_admin_plan_as_draftable_outline_rows(): void
    {
        $draft = $this->createDraft($this->admin(), ['mode' => 'manual', 'language' => 'Bangla', 'lessons' => [
            ['title' => 'Assess influence', 'module' => '', 'outcome' => 'Place a stakeholder on a grid', 'minutes' => 5],
            ['title' => 'Write the request', 'module' => 'Decisions', 'outcome' => 'Write a decision request', 'minutes' => 10],
        ]]);
        $this->assertSame('outline', $draft->stage);
        $this->assertEquals(['count' => 2, 'minutes' => 8], array_intersect_key($draft->brief, array_flip(['count', 'minutes'])));
        $lessons = $draft->lessons()->get();
        $this->assertSame(['মূল পাঠ', 'Decisions'], $lessons->pluck('module')->all());
        $this->assertSame(['ai', 'ai'], $lessons->pluck('seed')->all());
        $this->assertSame([1, 2], $lessons->pluck('position')->all());
    }

    public function test_validation_uses_the_prototype_messages(): void
    {
        $this->actingAs($this->admin());
        $cases = [
            'course' => ['title' => ''],
            'goals' => ['goals' => "  \n \n"],
            'count' => ['count' => 21],
            'lessons' => ['mode' => 'manual', 'lessons' => [['title' => 'One', 'module' => '', 'outcome' => '', 'minutes' => 5]]],
        ];
        $messages = [
            'course' => 'Complete the course information and select a valid planning mode.',
            'goals' => 'Enter at least one learning outcome, one per line.',
            'count' => 'Stay within the lesson limit and set 1–120 minutes per lesson.',
            'lessons' => 'Every manual lesson needs a title, outcome and duration.',
        ];
        foreach ($cases as $key => $changes) {
            $this->post('/pmwayadmin/learning/ai-courses', $this->brief($changes))->assertSessionHasErrors([$key => $messages[$key]]);
        }
        $this->assertSame(0, AiCourseDraft::query()->count());
    }

    public function test_brief_and_lesson_plan_text_has_no_length_or_line_limit(): void
    {
        $admin = $this->admin();
        $long = fn (string $word, int $length): string => mb_substr(str_repeat($word.' ', (int) ceil($length / (mb_strlen($word) + 1))), 0, $length);
        $goals = implode("\n", array_map(fn ($i) => "Outcome $i: ".$long('apply', 120), range(1, 300)));
        $references = implode("\n", array_map(fn ($i) => "Reference $i ".$long('source', 200), range(1, 60)));
        $fields = ['title' => $long('Title', 15000), 'topic' => $long('Topic', 10000), 'audience' => $long('Audience', 15000), 'blurb' => $long('Catalogue', 15000),
            'prerequisites' => $long('Prior', 15000), 'context' => $long('Context', 15000), 'constraints' => $long('Avoid', 15000)];
        $this->actingAs($admin)->post('/pmwayadmin/learning/ai-courses', $this->brief([...$fields, 'goals' => $goals, 'references' => $references]))->assertSessionHasNoErrors();

        $draft = AiCourseDraft::query()->sole();
        $this->assertSame(trim($fields['title']), $draft->title);
        $this->assertSame(trim($fields['audience']), $draft->audience);
        $this->assertSame(trim($fields['blurb']), $draft->blurb);
        $this->assertCount(300, $draft->brief['goals']);
        $this->assertCount(60, $draft->brief['references']);
        $this->assertSame(trim($fields['context']), $draft->brief['context']);

        $this->post('/pmwayadmin/learning/ai-courses', $this->brief(['mode' => 'manual', 'lessons' => [['title' => $long('Lesson', 12000), 'module' => $long('Module', 12000), 'outcome' => $long('Outcome', 15000), 'minutes' => 5]]]))->assertSessionHasNoErrors();
        $lesson = AiCourseDraft::query()->latest('id')->first()->lessons()->sole();
        $this->assertSame(trim($long('Lesson', 12000)), $lesson->title);
        $this->assertSame(trim($long('Outcome', 15000)), $lesson->outcome);
    }

    public function test_the_lesson_limit_follows_generation_settings(): void
    {
        $admin = $this->admin();
        $this->actingAs($admin)->put('/pmwayadmin/learning/ai-courses/settings', ['max_lessons' => 5, 'max_tokens' => 24000, 'retries' => 1])->assertSessionHas('status');
        $this->post('/pmwayadmin/learning/ai-courses', $this->brief(['count' => 6]))->assertSessionHasErrors(['count']);
        $this->put('/pmwayadmin/learning/ai-courses/settings', ['max_lessons' => 1, 'max_tokens' => 24000, 'retries' => 1])->assertSessionHasErrors(['settings' => 'Choose valid generation limits.']);
    }

    public function test_drafts_are_not_capped_and_can_be_deleted(): void
    {
        $admin = $this->admin();
        $this->actingAs($admin);
        // No draft limit: creating many drafts in a row always succeeds.
        for ($i = 0; $i < 12; $i++) {
            $this->post('/pmwayadmin/learning/ai-courses', $this->brief(['count' => 2]))->assertSessionHasNoErrors();
        }
        $this->assertSame(12, AiCourseDraft::query()->count());

        // A working draft (no published release) is removed from the database entirely,
        // taking its lessons with it, which frees room for new ones.
        $this->post('/pmwayadmin/learning/ai-courses', $this->brief(['mode' => 'manual', 'lessons' => [
            ['title' => 'Lesson one', 'module' => '', 'outcome' => 'Do a thing', 'minutes' => 5],
        ]]))->assertSessionHasNoErrors();
        $draft = AiCourseDraft::query()->latest('id')->firstOrFail();
        $this->assertSame(1, $draft->lessons()->count());

        $this->delete("/pmwayadmin/learning/ai-courses/{$draft->id}")
            ->assertRedirect(route('admin.ai-courses.index'))->assertSessionHas('status', 'Draft discarded.');
        $this->assertDatabaseMissing('ai_course_drafts', ['id' => $draft->id]);
        $this->assertDatabaseMissing('ai_course_lessons', ['draft_id' => $draft->id]);
        $this->assertSame(12, AiCourseDraft::query()->count());
    }

    public function test_pages_render_with_contract_props(): void
    {
        $admin = $this->admin();
        $draft = $this->createDraft($admin);
        $this->actingAs($admin);
        $this->get('/pmwayadmin/learning/ai-courses')->assertOk()->assertInertia(fn (Assert $page) => $page->component('admin/ai-courses/Overview')
            ->where('lastDraft.id', $draft->id)->where('inReview', 0)->where('approved', 0)->where('issueCount', 0)->where('latestIssueDraftId', null)
            ->where('links.testLab', null)->has('links.analytics')->has('links.challengeActivity')->has('links.aiUsage'));
        $this->get('/pmwayadmin/learning/ai-courses/all?stage=draft')->assertOk()->assertInertia(fn (Assert $page) => $page->component('admin/ai-courses/Index')
            ->where('filter', 'draft')->has('drafts', 1)->where('drafts.0.lessonCount', 0)->where('drafts.0.rollup', null)->where('drafts.0.analyticsHref', null)->where('draftCount', 1)->where('archived', []));
        $this->get('/pmwayadmin/learning/ai-courses/create')->assertOk()->assertInertia(fn (Assert $page) => $page->component('admin/ai-courses/Create')
            ->where('options.levels.0.value', 'Foundations')->where('options.tiers.2.value', 'Premium')->where('draftCount', 1));
        $this->get('/pmwayadmin/learning/ai-courses/review')->assertOk()->assertInertia(fn (Assert $page) => $page->component('admin/ai-courses/ReviewQueue')->has('drafts', 0));
        $this->get('/pmwayadmin/learning/ai-courses/releases')->assertOk()->assertInertia(fn (Assert $page) => $page->component('admin/ai-courses/Releases')->where('max', 100));
        $this->get('/pmwayadmin/learning/ai-courses/guide')->assertOk()->assertInertia(fn (Assert $page) => $page->component('admin/ai-courses/Guide'));
        $this->get('/pmwayadmin/learning/ai-courses/all?stage=bogus')->assertSessionHasErrors('stage');
        $this->get("/pmwayadmin/learning/ai-courses/{$draft->id}/9")->assertNotFound();
    }
}
