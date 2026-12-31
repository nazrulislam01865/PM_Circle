<?php

namespace Tests\Feature\Learning\AiCourses;

use App\Domain\AI\Support\AiFailure;
use App\Models\AiCourseDraft;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Inertia\Testing\AssertableInertia as Assert;
use Tests\TestCase;

/** "Edit with AI" answers with changed text. The person saves it through the ordinary save. */
final class AiCourseEditWithAiTest extends TestCase
{
    use AiCourseTestSupport;
    use RefreshDatabase;

    private const LIBRARY = '/pmwayadmin/learning/courses/ai-edit';

    protected function setUp(): void
    {
        parent::setUp();
        $this->setUpAiCourses();
    }

    /** @return array{0: AiCourseDraft, 1: string} */
    private function lesson(): array
    {
        $draft = $this->createDraft($this->admin(), ['mode' => 'manual', 'lessons' => [['title' => 'Only lesson', 'module' => '', 'outcome' => 'Do it', 'minutes' => 5]]]);
        $url = "/pmwayadmin/learning/ai-courses/{$draft->id}/lessons/{$draft->lessons()->sole()->id}";
        $this->put($url.'/content', $this->contentPayload())->assertSessionHasNoErrors();

        return [$draft, $url];
    }

    private function answer(mixed $part, bool $changed = true): void
    {
        $this->provider->queue[] = ['changed' => $changed, 'note' => 'Made it shorter.', 'part' => $part];
    }

    public function test_a_section_keeps_its_pictures_and_untouched_lines_and_nothing_is_saved(): void
    {
        [$draft, $url] = $this->lesson();
        $before = $draft->lessons()->sole()->content;
        $picture = '[image=/storage/x.webp|75|A site]';
        $text = "[size=20]Keep [b]this[/b] line.[/size]\n$picture\nA long line to change.";
        $this->answer(['title' => 'Context', 'text' => "Keep this line.\n{{KEEP_1}}\nA short line."]);
        $response = $this->postJson($url.'/ai-edit', ['instruction' => 'Make it shorter', 'kind' => 'block', 'value' => ['title' => 'Context', 'text' => $text]])
            ->assertOk()->assertJson(['changed' => true, 'note' => 'Made it shorter.', 'removed' => 0]);
        $this->assertSame("[size=20]Keep [b]this[/b] line.[/size]\n$picture\nA short line.", $response->json('value.text'));
        $this->assertStringNotContainsString('[image=', $this->provider->calls[0][1]['part']['text'], 'The model never sees the picture address.');
        $this->assertSame($before, $draft->lessons()->sole()->content);

        $this->answer(['title' => 'Context', 'text' => 'Keep this line.']);
        $this->postJson($url.'/ai-edit', ['instruction' => 'Remove the picture', 'kind' => 'block', 'value' => ['title' => 'Context', 'text' => $text]])
            ->assertOk()->assertJsonPath('removed', 1);
    }

    public function test_every_part_comes_back_in_the_shape_the_lesson_saves(): void
    {
        [$draft, $url] = $this->lesson();
        $quiz = ['q' => 'Harder question?', 'a' => 'One', 'b' => 'Two', 'c' => 'Three', 'correct' => 2, 'why' => 'Three is right.'];
        $check = ['kind' => 'question', 'difficulty' => 'Hard', 'question_type' => 'single_choice', 'prompt' => 'A harder check?', 'scenario_text' => null,
            'options' => ['A' => 'Cause', 'B' => 'Owner', 'C' => 'Date', 'D' => 'Status'], 'correct_option' => 'B', 'explanation' => 'The owner acts.',
            'option_explanations' => ['A' => 'No.', 'B' => 'Yes.', 'C' => 'No.', 'D' => 'No.']];
        $practice = ['prompt' => 'New practice.', 'front' => 'New front', 'back' => 'New back', 'scenario' => ['question' => 'New case?', 'answer' => 'New answer.']];
        $body = $this->contentPayload();
        $ask = fn (string $kind, mixed $value) => $this->postJson($url.'/ai-edit', ['instruction' => 'Make it harder', 'kind' => $kind, 'value' => $value, 'reading' => 'Specific reading text.'])->assertOk()->json('value');

        $this->answer($quiz);
        $body = [...$body, ...$ask('quiz', array_intersect_key($body, $quiz))];
        $this->answer($practice);
        $body = [...$body, ...$ask('practice', array_intersect_key($body, $practice))];
        $this->answer($check);
        $body['knowledge_checks'] = [$ask('check', $body['knowledge_checks'][0])];
        $this->answer(['First point', 'Second point']);
        $body['takeaways'] = $ask('takeaways', $body['takeaways']);
        $this->answer([['term' => 'Risk', 'meaning' => 'A new meaning.']]);
        $body['glossary'] = $ask('glossary', $body['glossary']);
        $this->answer([['question' => 'Is an issue a risk?', 'answer' => 'A new answer.']]);
        $body['faq'] = $ask('faq', $body['faq']);
        $this->assertSame('Specific reading text.', $this->provider->calls[0][1]['lesson_reading']);

        $this->put($url.'/content', $body)->assertSessionHasNoErrors();
        $saved = $draft->lessons()->sole()->content;
        $this->assertSame(['Harder question?', 2], [$saved['quiz']['q'], $saved['quiz']['correct']]);
        $this->assertSame(['New practice.', 'New front', 'New case?'], [$saved['prompt'], $saved['cue']['front'], $saved['scenario']['question']]);
        $this->assertSame(['A harder check?', 'B'], [$saved['knowledge_checks'][0]['prompt'], $saved['knowledge_checks'][0]['correct_option']]);
        $this->assertSame(['First point', 'Second point'], $saved['takeaways']);
        $this->assertSame(['A new meaning.', 'A new answer.'], [$saved['glossary'][0]['meaning'], $saved['faq'][0]['answer']]);
    }

    public function test_an_unchanged_part_says_so_and_a_broken_answer_is_refused(): void
    {
        [, $url] = $this->lesson();
        $quiz = array_intersect_key($this->contentPayload(), array_flip(['q', 'a', 'b', 'c', 'correct', 'why']));
        $this->answer($quiz, false);
        $this->postJson($url.'/ai-edit', ['instruction' => 'Shorten the example', 'kind' => 'quiz', 'value' => $quiz])->assertOk()->assertJson(['changed' => false, 'value' => $quiz]);

        $this->answer([...$quiz, 'b' => 'correct answer']);
        $this->postJson($url.'/ai-edit', ['instruction' => 'Harder', 'kind' => 'quiz', 'value' => $quiz])->assertStatus(503)->assertJsonPath('message', 'AI did not return usable text. Try again, or ask for a smaller change.');

        $practice = ['prompt' => 'P', 'front' => 'F', 'back' => 'B', 'scenario' => null];
        $this->answer([...$practice, 'scenario' => ['question' => ['bad'], 'answer' => 'x']]);
        $this->postJson($url.'/ai-edit', ['instruction' => 'Harder', 'kind' => 'practice', 'value' => $practice])->assertStatus(503);

        $this->provider->queue[] = new AiFailure('PROVIDER_STATUS_UNKNOWN', 503);
        $this->postJson($url.'/ai-edit', ['instruction' => 'Harder', 'kind' => 'example', 'value' => 'Text'])->assertStatus(503)->assertJsonStructure(['message']);

        $this->postJson($url.'/ai-edit', ['instruction' => '', 'kind' => 'example', 'value' => 'Text'])->assertJsonValidationErrors('instruction');
        $this->postJson($url.'/ai-edit', ['instruction' => 'x', 'kind' => 'text', 'value' => 'Text'])->assertJsonValidationErrors('kind');
        $this->postJson($url.'/ai-edit', ['instruction' => 'x', 'kind' => 'block', 'value' => ['title' => 'T', 'text' => '']])->assertJsonValidationErrors('value');
    }

    public function test_ai_edits_are_counted_in_the_usage_of_the_course(): void
    {
        [$draft, $url] = $this->lesson();
        $this->answer('A new example.');
        $this->postJson($url.'/ai-edit', ['instruction' => 'New example', 'kind' => 'example', 'value' => 'Old example.'])->assertOk();
        $this->get("/pmwayadmin/learning/ai-courses/{$draft->id}/3")->assertInertia(fn (Assert $page) => $page
            ->where('draft.aiUsage.tokens', 450)->where('draft.aiUsage.parts', fn ($parts) => collect($parts)->firstWhere('key', 'edits')['tokens'] === 450));
    }

    public function test_library_text_is_changed_without_a_course_and_long_text_is_refused(): void
    {
        $this->actingAs($this->admin());
        $this->answer("## Start\nShort text.");
        $this->postJson(self::LIBRARY, ['instruction' => 'Shorter', 'kind' => 'text', 'value' => "## Start\nA much longer text."])
            ->assertOk()->assertJson(['changed' => true, 'value' => "## Start\nShort text."]);
        $this->postJson(self::LIBRARY, ['instruction' => 'Shorter', 'kind' => 'text', 'value' => str_repeat('a', 12001)])
            ->assertJsonValidationErrors(['value' => 'This text is too long for one AI edit. Choose one section of it.']);
        $this->assertCount(1, $this->provider->calls);
    }

    public function test_only_staff_who_may_create_and_edit_can_ask_and_the_list_shows_who_can_edit(): void
    {
        [$draft, $url] = $this->lesson();
        $body = ['instruction' => 'x', 'kind' => 'example', 'value' => 'Text'];
        $count = DB::table('ai_course_lessons')->count();
        foreach ([['courses.view'], ['courses.view', 'courses.publish'], ['courses.view', 'courses.create', 'courses.edit_own']] as $permissions) {
            $this->actingAs($this->admin($permissions))->postJson($url.'/ai-edit', $body)->assertForbidden();
            $this->get('/pmwayadmin/learning/ai-courses/all')->assertInertia(fn (Assert $page) => $page->where('drafts.0.canEdit', false));
        }
        $this->actingAs($this->admin(['courses.view']))->postJson(self::LIBRARY, ['instruction' => 'x', 'kind' => 'text', 'value' => 'Text'])->assertForbidden();
        $this->actingAs($this->member())->postJson($url.'/ai-edit', $body)->assertForbidden();
        $this->assertSame([[], $count], [$this->provider->calls, DB::table('ai_course_lessons')->count()]);
        $this->actingAs($this->admin())->get('/pmwayadmin/learning/ai-courses/all')->assertInertia(fn (Assert $page) => $page->where('drafts.0.canEdit', true));
        $this->assertNotNull($draft);
    }
}
