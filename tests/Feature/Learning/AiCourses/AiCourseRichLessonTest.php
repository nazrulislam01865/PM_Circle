<?php

namespace Tests\Feature\Learning\AiCourses;

use App\Models\AiCourseJob;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Inertia\Testing\AssertableInertia as Assert;
use Tests\TestCase;

/** Knowledge checks, glossary, practice scenario and FAQ: generation, presentation, editing and structure rule 8. */
final class AiCourseRichLessonTest extends TestCase
{
    use AiCourseTestSupport;
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->setUpAiCourses();
    }

    private function draftWithLesson(): array
    {
        $admin = $this->admin();
        $draft = $this->createDraft($admin, ['mode' => 'manual', 'lessons' => [['title' => 'Planned lesson', 'module' => 'Core', 'outcome' => 'Write a risk entry', 'minutes' => 6]]]);

        return [$admin, $draft, $draft->lessons()->sole()];
    }

    public function test_the_lesson_prompt_is_schema_version_three_with_a_larger_output_limit(): void
    {
        $feature = DB::table('ai_features')->where('code', 'course_lesson_draft')->first();
        $prompt = DB::table('ai_prompt_versions')->where('feature_code', 'course_lesson_draft')->where('version', $feature->prompt_version)->first();
        $this->assertSame(['3', 5000], [$prompt->schema_version, (int) $feature->max_output_tokens]);
        $this->assertNotNull($prompt->published_at);
        $this->assertStringContainsString('knowledge_check_rules', $prompt->template);
        $this->assertArrayHasKey('knowledge_checks', json_decode($prompt->output_schema, true)['properties']);
        // Version 1 stays readable for history.
        $this->assertTrue(DB::table('ai_prompt_versions')->where('feature_code', 'course_lesson_draft')->where('schema_version', '1')->exists());
    }

    public function test_generation_keeps_valid_checks_of_every_type_and_drops_invalid_ones(): void
    {
        [$admin, $draft, $lesson] = $this->draftWithLesson();
        // open_ended is switched off in master data: the model is told so and such checks are dropped.
        DB::table('master_data_options')->where('category', 'question_type')->where('value', 'open_ended')->update(['is_active' => false]);
        $valid = $this->aiChecks();
        $invalid = [
            ['kind' => 'question', 'difficulty' => 'Easy', 'question_type' => 'single_choice', 'prompt' => 'Duplicate options', 'scenario_text' => null,
                'options' => ['A' => 'Same', 'B' => 'same', 'C' => 'Other', 'D' => 'Last'], 'correct_option' => 'A', 'explanation' => 'x'],
            ['kind' => 'question', 'difficulty' => 'Easy', 'question_type' => 'multiple_choice', 'prompt' => 'Only one correct', 'scenario_text' => null,
                'options' => ['A' => 'One', 'B' => 'Two', 'C' => 'Three', 'D' => 'Four'], 'correct_option' => 'B', 'explanation' => 'x'],
            ['kind' => 'question', 'difficulty' => 'Easy', 'question_type' => 'true_false', 'prompt' => 'Bad key', 'scenario_text' => null,
                'options' => ['A' => 'True', 'B' => 'False', 'C' => null, 'D' => null], 'correct_option' => 'C', 'explanation' => 'x'],
            ['kind' => 'question', 'difficulty' => 'Easy', 'question_type' => 'numeric', 'prompt' => 'Words, not a number', 'scenario_text' => null,
                'options' => ['A' => '', 'B' => '', 'C' => '', 'D' => ''], 'correct_option' => 'two days', 'explanation' => 'x'],
            ['kind' => 'question', 'difficulty' => 'Easy', 'question_type' => 'open_ended', 'prompt' => 'Inactive type', 'scenario_text' => null,
                'options' => ['A' => null, 'B' => null, 'C' => null, 'D' => null], 'correct_option' => 'A model answer', 'explanation' => 'x'],
            ['kind' => 'question', 'difficulty' => 'Impossible', 'question_type' => 'single_choice', 'prompt' => 'Unknown difficulty', 'scenario_text' => null,
                'options' => ['A' => 'One', 'B' => 'Two', 'C' => 'Three', 'D' => 'Four'], 'correct_option' => 'A', 'explanation' => 'x'],
            ['kind' => 'question', 'difficulty' => 'Easy', 'question_type' => 'single_choice', 'prompt' => '', 'scenario_text' => null,
                'options' => ['A' => 'One', 'B' => 'Two', 'C' => 'Three', 'D' => 'Four'], 'correct_option' => 'A', 'explanation' => 'Empty prompt breaks the item schema.'],
        ];
        $invalid = $this->withFeedback($invalid);
        $this->provider->queue = [[...$this->lessonResult(), 'knowledge_checks' => [$invalid[0], $valid[0], $invalid[1], $valid[1], $invalid[2], $valid[2], $invalid[3], $valid[3], $invalid[4], $invalid[5], $invalid[6]]]];
        $this->post("/pmwayadmin/learning/ai-courses/{$draft->id}/drafts")->assertSessionHasNoErrors();

        $this->assertSame('completed', AiCourseJob::query()->sole()->status);
        $rules = $this->provider->calls[0][1]['knowledge_check_rules'];
        $this->assertSame(['single_choice', 'multiple_choice', 'true_false', 'fill_blank', 'numeric'], array_column($rules['allowed_question_types'], 'question_type'));
        $this->assertSame(['Easy', 'Moderate', 'Hard'], $rules['allowed_difficulties']);
        $this->assertSame(['question', 'scenario'], array_column($rules['allowed_kinds'], 'kind'));
        $content = $lesson->refresh()->content;
        $this->assertSame(['single_choice', 'multiple_choice', 'true_false', 'numeric'], array_column($content['knowledge_checks'], 'question_type'));
        $this->assertSame(['A' => '', 'B' => '', 'C' => '', 'D' => ''], $content['knowledge_checks'][3]['options']);
        $this->assertSame('A supplier warns of a delay.', $content['knowledge_checks'][1]['scenario_text']);
        $this->assertCount(2, $content['glossary']);
        $this->assertSame('Your supplier warns of a two-week delay. Write the risk entry.', $content['scenario']['question']);
        $this->assertCount(2, $content['faq']);

        $this->get("/pmwayadmin/learning/ai-courses/{$draft->id}/3")->assertInertia(fn (Assert $page) => $page
            ->where('draft.lessons.0.content.knowledgeChecks.1', [
                'kind' => 'scenario', 'difficulty' => 'Moderate', 'questionType' => 'multiple_choice', 'prompt' => 'Which two belong in the entry?',
                'scenarioText' => 'A supplier warns of a delay.', 'options' => ['A' => 'Cause', 'B' => 'Favourite colour', 'C' => 'Impact', 'D' => 'Lunch order'],
                'correctOption' => 'A,C', 'explanation' => 'Cause and impact describe the risk.',
                'optionExplanations' => ['A' => 'About Cause.', 'B' => 'About Favourite colour.', 'C' => 'About Impact.', 'D' => 'About Lunch order.'], 'revisitSectionOrder' => 1])
            ->where('draft.lessons.0.content.knowledgeChecks.2.options', ['A' => 'True', 'B' => 'False', 'C' => '', 'D' => ''])
            ->where('draft.lessons.0.content.glossary.0', ['term' => 'Risk', 'meaning' => 'An uncertain event that affects objectives.'])
            ->where('draft.lessons.0.content.scenario.answer', 'Cause: supplier capacity. Event: late delivery. Impact: launch slips two weeks.')
            ->where('draft.lessons.0.content.faq.1.question', 'Who owns a risk?')
            ->where('options.questionTypes', fn ($types) => collect($types)->pluck('value')->all() === ['single_choice', 'multiple_choice', 'true_false', 'fill_blank', 'numeric'])
            ->where('options.questionTypes.0.label', 'Single choice')
            ->where('options.difficulties', [['value' => 'Easy', 'label' => 'Easy'], ['value' => 'Moderate', 'label' => 'Moderate'], ['value' => 'Hard', 'label' => 'Hard']])
            ->where('options.questionKinds', [['value' => 'question', 'label' => 'Standard question'], ['value' => 'scenario', 'label' => 'Scenario-based question']]));
        $this->post("/pmwayadmin/learning/ai-courses/{$draft->id}/checks")->assertSessionHas('status', 'Structure checks passed. Human review is still required.');
    }

    public function test_a_lesson_with_no_valid_knowledge_check_fails_and_is_metered(): void
    {
        [, $draft, $lesson] = $this->draftWithLesson();
        $bad = $this->aiChecks()[0];
        $bad['options']['B'] = 'cause';
        // The model is asked once more for an answer in the course format; both answers are metered.
        $this->provider->queue = [[...$this->lessonResult(), 'knowledge_checks' => [$bad]], [...$this->lessonResult(), 'knowledge_checks' => [$bad]]];
        $this->post("/pmwayadmin/learning/ai-courses/{$draft->id}/drafts")->assertSessionHas('status', 'The job failed. Check the job status and AI Setup.');
        $job = AiCourseJob::query()->sole();
        $this->assertCount(2, $this->provider->calls);
        $this->assertSame(['failed', 'INVALID_AI_RESPONSE', 900], [$job->status, $job->error_code, $job->actual_tokens]);
        $request = DB::table('ai_requests')->where('id', $job->ai_request_id)->first();
        $this->assertSame(['INVALID_AI_RESPONSE', 400, 50], [$request->error_code, (int) $request->input_tokens, (int) $request->output_tokens]);
        $this->assertNull($lesson->refresh()->content);
    }

    public function test_old_drafts_present_empty_knowledge_checks_glossary_and_faq(): void
    {
        [, $draft, $lesson] = $this->draftWithLesson();
        $lesson->forceFill(['content' => ['module' => 'Core', 'blocks' => [['title' => 'T', 'text' => 'X']], 'takeaways' => ['a'], 'prompt' => 'p', 'cue' => ['front' => 'f', 'back' => 'b'],
            'quiz' => ['q' => 'q', 'options' => ['A', 'B', 'C'], 'correct' => 0, 'why' => 'w']]])->save();
        $this->get("/pmwayadmin/learning/ai-courses/{$draft->id}/3")->assertInertia(fn (Assert $page) => $page
            ->where('draft.lessons.0.content.knowledgeChecks', [])->where('draft.lessons.0.content.glossary', [])
            ->where('draft.lessons.0.content.scenario', null)->where('draft.lessons.0.content.faq', []));
        // Rule 8: an old draft has no knowledge checks yet.
        $this->post("/pmwayadmin/learning/ai-courses/{$draft->id}/checks")->assertSessionHasErrors('checks');
        $this->assertSame(['knowledge checks'], $draft->refresh()->qa['issues'][0]['missing']);
    }

    public function test_lesson_content_put_validates_knowledge_checks_with_the_course_rules(): void
    {
        [, $draft, $lesson] = $this->draftWithLesson();
        $url = "/pmwayadmin/learning/ai-courses/{$draft->id}/lessons/{$lesson->id}/content";
        $cases = [
            [['options' => ['A' => 'Cause', 'B' => 'cause', 'C' => 'Date', 'D' => 'Status']], 'knowledge_checks.0.options', 'Enter different answer options.'],
            [['options' => ['A' => 'Cause', 'B' => '', 'C' => 'Date', 'D' => 'Status']], 'knowledge_checks.0.options', 'Provide all four answer options.'],
            [['question_type' => 'multiple_choice', 'correct_option' => 'A'], 'knowledge_checks.0.correct_option', 'Select at least two different correct options.'],
            [['question_type' => 'true_false', 'correct_option' => 'C', 'options' => ['A' => '', 'B' => '', 'C' => '', 'D' => '']], 'knowledge_checks.0.correct_option', 'Select one correct option.'],
            [['question_type' => 'numeric', 'correct_option' => '1,000', 'options' => []], 'knowledge_checks.0.correct_option', 'Enter a valid decimal number, without a unit or thousands separator.'],
            [['question_type' => 'open_ended', 'correct_option' => 'Model answer', 'explanation' => '', 'options' => []], 'knowledge_checks.0.explanation', null],
            [['kind' => 'question', 'scenario_text' => 'A warehouse team...'], 'knowledge_checks.0.kind', 'Choose Scenario-based question when scenario text or video is provided.'],
            [['difficulty' => 'Impossible'], 'knowledge_checks.0.difficulty', null],
            [['question_type' => 'essay'], 'knowledge_checks.0.question_type', null],
        ];
        foreach ($cases as [$changes, $key, $message]) {
            $response = $this->put($url, $this->contentPayload(['knowledge_checks' => [$this->contentCheck(), $this->contentCheck($changes)]]));
            $key = str_replace('knowledge_checks.0', 'knowledge_checks.1', $key);
            $message === null ? $response->assertSessionHasErrors([$key]) : $response->assertSessionHasErrors([$key => $message]);
            $response->assertSessionDoesntHaveErrors(['content', 'knowledge_checks.0.correct_option']);
        }
        $this->put($url, $this->contentPayload(['glossary' => [['term' => 'Risk', 'meaning' => '']]]))->assertSessionHasErrors(['glossary.0.meaning']);
        $this->put($url, $this->contentPayload(['scenario' => ['question' => 'Only a question', 'answer' => '']]))->assertSessionHasErrors(['scenario.answer']);
        $this->put($url, $this->contentPayload(['faq' => [['question' => '', 'answer' => 'An answer']]]))->assertSessionHasErrors(['faq.0.question']);
        $this->put($url, $this->contentPayload(['knowledge_checks' => array_fill(0, 11, $this->contentCheck())]))->assertSessionHasErrors(['knowledge_checks']);
        $this->assertNull($lesson->refresh()->content);

        // Valid types of every kind save in the stored shape; unused options are blank.
        $checks = [
            $this->contentCheck(),
            $this->contentCheck(['kind' => 'scenario', 'scenario_text' => 'A supplier is late.', 'question_type' => 'true_false', 'correct_option' => 'B', 'options' => ['A' => '', 'B' => '', 'C' => '', 'D' => '']]),
            $this->contentCheck(['question_type' => 'open_ended', 'correct_option' => 'Name the cause, event and impact.', 'explanation' => 'A good answer names all three.', 'options' => []]),
        ];
        $this->put($url, $this->contentPayload(['knowledge_checks' => $checks, 'scenario' => ['question' => '', 'answer' => '']]))->assertSessionHas('status', 'Lesson content saved.');
        $content = $lesson->refresh()->content;
        $this->assertSame(['single_choice', 'true_false', 'open_ended'], array_column($content['knowledge_checks'], 'question_type'));
        $this->assertSame(['A' => 'True', 'B' => 'False', 'C' => '', 'D' => ''], $content['knowledge_checks'][1]['options']);
        $this->assertSame(['A' => '', 'B' => '', 'C' => '', 'D' => ''], $content['knowledge_checks'][2]['options']);
        $this->assertNull($content['scenario']);
        $this->assertSame([['term' => 'Risk', 'meaning' => 'An uncertain event.']], $content['glossary']);

        // A body without the new keys keeps the saved knowledge checks, glossary, scenario and FAQ.
        $body = $this->contentPayload(['why' => 'Changed explanation.']);
        unset($body['knowledge_checks'], $body['glossary'], $body['scenario'], $body['faq']);
        $this->put($url, $body)->assertSessionHasNoErrors();
        $this->assertCount(3, $lesson->refresh()->content['knowledge_checks']);
        $this->assertCount(1, $lesson->content['faq']);
        $this->post("/pmwayadmin/learning/ai-courses/{$draft->id}/checks")->assertSessionHas('status');

        // Rule 8: a stored check that breaks its type rules fails the structure check.
        $content = $lesson->content;
        $content['knowledge_checks'][0]['correct_option'] = 'E';
        $lesson->forceFill(['content' => $content])->save();
        $this->post("/pmwayadmin/learning/ai-courses/{$draft->id}/checks")->assertSessionHasErrors('checks');
        $this->assertSame([['name' => 'Planned lesson', 'missing' => ['knowledge checks']]], $draft->refresh()->qa['issues']);
    }
}
