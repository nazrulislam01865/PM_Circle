<?php

namespace Tests\Feature\Learning\AiCourses;

use App\Domain\Learning\AiCourses\CourseDetails;
use App\Domain\Learning\AiCourses\CourseRichText;
use App\Models\AiCourseJob;
use App\Models\AiCourseSettings;
use App\Models\LearningCourse;
use App\Services\Learning\CourseDraftReview;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Queue;
use Inertia\Testing\AssertableInertia as Assert;
use Tests\TestCase;

/** Tags, optional covers, complete course library fields, real reference links and formatted reading. */
final class AiCourseCompleteFieldsTest extends TestCase
{
    use AiCourseTestSupport;
    use RefreshDatabase;

    private const BASE = '/pmwayadmin/learning/ai-courses/';

    protected function setUp(): void
    {
        parent::setUp();
        $this->setUpAiCourses();
    }

    public function test_tags_are_saved_cleaned_edited_and_limited(): void
    {
        $admin = $this->admin();
        $draft = $this->createDraft($admin, ['tags' => ['Risk', ' risk ', '#Agile']]);
        $this->assertSame(['Risk', 'Agile'], $draft->brief['tags']);
        $values = ['title' => $draft->title, 'topic' => $draft->topic, 'tier' => $draft->tier, 'level' => $draft->level, 'audience' => $draft->audience, 'blurb' => $draft->blurb];
        $this->put(self::BASE.$draft->id.'/brief', [...$values, 'tags' => ['Scrum']])->assertSessionHasNoErrors();
        $this->assertSame(['Scrum'], $draft->refresh()->brief['tags']);
        // An older screen that sends no tags leaves them alone.
        $this->put(self::BASE.$draft->id.'/brief', $values)->assertSessionHasNoErrors();
        $this->assertSame(['Scrum'], $draft->refresh()->brief['tags']);
        $this->post(self::BASE, $this->brief(['tags' => array_map(fn (int $i): string => "Tag $i", range(1, 13))]))->assertSessionHasErrors('tags');
    }

    public function test_a_cover_is_made_only_on_request_and_can_be_declined(): void
    {
        Queue::fake();
        AiCourseSettings::current()->update(['cover_enabled' => true]);
        $admin = $this->admin();
        $lessons = ['mode' => 'manual', 'lessons' => [['title' => 'Plan', 'module' => 'Core', 'outcome' => 'Plan a sprint', 'minutes' => 5]]];
        $this->assertSame('missing', $this->createDraft($admin, $lessons)->cover_status);
        $draft = $this->createDraft($admin, $lessons);
        $this->post(self::BASE.$draft->id.'/cover', ['prompt' => str_repeat('a', 4001)])->assertSessionHasErrors('prompt');
        $this->post(self::BASE.$draft->id.'/cover', ['prompt' => 'A calm harbour'])->assertSessionHasNoErrors();
        $this->assertSame(['queued', 'A calm harbour', true], [$draft->refresh()->cover_status, $draft->brief['cover_prompt'], $draft->cover_required]);
        $this->delete(self::BASE.$draft->id.'/cover')->assertSessionHasErrors('cover');
        $draft->forceFill(['cover_status' => 'failed'])->save();
        $this->delete(self::BASE.$draft->id.'/cover')->assertSessionHasNoErrors();
        $this->assertSame(['missing', false], [$draft->refresh()->cover_status, $draft->cover_required]);
    }

    public function test_a_generated_course_fills_the_course_library_and_republishing_does_not_duplicate_links(): void
    {
        config(['pmwaypoint.ai_courses_publish' => true]);
        $admin = $this->admin();
        $draft = $this->createDraft($admin, ['count' => 1, 'tags' => ['My tag'], 'references' => "PMI risk guide - https://example.org/risk?a=1\nPMBOK Guide, 7th edition"]);
        $lesson = $this->lessonResult();
        $lesson['blocks'][0]['text'] = "## Steps\n1) Name it\n2) Score it\n\n> Key point: <b>act</b> early. See [this](https://bad.test).\n==One owner==";
        $lesson['reference_numbers'] = [1, 9];
        $this->provider->queue = [$this->outline(1), $lesson];
        $this->post(self::BASE.$draft->id.'/outline')->assertSessionHasNoErrors();
        $this->post(self::BASE.$draft->id.'/drafts')->assertSessionHasNoErrors();
        $this->assertSame(['completed', 'completed'], AiCourseJob::query()->orderBy('id')->pluck('status')->all());
        $this->assertSame('PMI risk guide - https://example.org/risk?a=1', $this->provider->calls[1][1]['course']['reference_notes'][0]);
        $this->publish($draft);

        $course = LearningCourse::query()->findOrFail($draft->refresh()->learning_course_id);
        $page = $course->presentationData();
        $this->assertStringContainsString('### What you will practise', $course->overview);
        $this->assertSame(['My tag'], $page['tags'], 'Tags the author chose are kept.');
        $this->assertSame('Who is this course for?', $page['faq'][0]['question']);
        $this->assertSame([], $page['practice_examples'], 'Lesson scenarios are not listed a second time under Practice.');
        $this->assertSame("PMI risk guide — https://example.org/risk?a=1\nPMBOK Guide, 7th edition", $page['source_attribution']);
        $this->assertSame('The workplace examples are fictional.', $page['course_note']);
        $this->assertSame('What a risk is.', $course->outline[0]['summary']);
        $this->assertTrue($course->practice_enabled);
        $row = $course->lessons[0];
        foreach (['title', 'body', 'reading_heading', 'takeaway', 'example', 'when_to_apply', 'application', 'references', 'learning_outcome', 'glossary', 'faq', 'cue_cards', 'practice_scenario', 'takeaway_rows'] as $field) {
            $this->assertNotEmpty($row[$field], $field);
        }
        $this->assertTrue($row['reading_formatted']);
        $this->assertStringContainsString("### Steps\n1. Name it\n2. Score it", $row['body']);
        $this->assertStringContainsString('[box=none,eee9fd,none,0,solid]**Key point:** act early. See this.', $row['body']);
        $this->assertStringNotContainsString('bad.test', $row['body']);
        $this->assertSame([['source_title' => 'PMI risk guide', 'source_locator' => 'https://example.org/risk?a=1']], $row['reference_citations']);
        $question = DB::table('learning_course_questions')->where('course_id', $course->id)->where('question_type', 'single_choice')->first();
        $this->assertStringContainsString('About Cause.', (string) $question->option_explanations);
        app(CourseDraftReview::class)->verify($course, [...$course->only(['title', 'summary', 'overview', 'category', 'level', 'minutes', 'access_tier', 'objectives', 'outline', 'lessons']),
            'is_published' => true, 'presentation' => $page]);

        // The administrator's own settings survive a republish.
        $course->update(['certificate_enabled' => true, 'practice_enabled' => false]);
        $this->post(self::BASE.$draft->id.'/reopen')->assertSessionHasNoErrors();
        $this->publish($draft);
        $this->assertSame([true, false], [$course->refresh()->certificate_enabled, $course->practice_enabled]);
    }

    public function test_missing_course_page_details_can_be_generated_edited_and_are_kept(): void
    {
        $admin = $this->admin();
        $draft = $this->createDraft($admin, ['mode' => 'manual', 'lessons' => [['title' => 'Plan', 'module' => 'Foundations', 'outcome' => 'Plan a sprint', 'minutes' => 5]]]);
        $this->provider->queue = [$this->outline(1)];
        $this->post(self::BASE.$draft->id.'/details')->assertSessionHasNoErrors();
        $this->get(self::BASE.$draft->id.'/3')->assertInertia(fn (Assert $page) => $page->where('draft.details.missing', [])->where('draft.latestJob.name', 'Course page details')
            ->where('draft.details.modules', [['module' => 'Foundations', 'summary' => 'What a risk is.']]));
        $this->put(self::BASE.$draft->id.'/details', ['overview' => 'My own text', 'note' => '', 'tags' => ['Mine'], 'faq' => [], 'modules' => [['module' => 'Foundations', 'summary' => 'Mine too']]])->assertSessionHasNoErrors();
        $this->provider->queue = [$this->outline(1)];
        $this->post(self::BASE.$draft->id.'/details')->assertSessionHasNoErrors();
        $details = CourseDetails::stored($draft->refresh());
        $this->assertSame(['My own text', 'Mine too', 2, ['Mine']], [$details['overview'], $details['modules']['Foundations'], count($details['faq']), $draft->brief['tags']]);
        $this->post(self::BASE.$draft->id.'/details')->assertSessionHasErrors('draft');
    }

    public function test_reference_lines_become_links_without_adding_sources(): void
    {
        $this->assertSame([
            ['source_title' => 'example.org', 'source_locator' => 'https://www.example.org/a'],
            ['source_title' => 'Guide', 'source_locator' => 'https://www.pmi.org'],
            ['source_title' => 'A printed book', 'source_locator' => ''],
        ], CourseDetails::citations(['https://www.example.org/a.', 'Guide: www.pmi.org', 'A printed book', ' ']));
        $this->assertSame('Budget < 10 & rising', CourseRichText::format('Budget < 10 & rising', 100));
        $this->assertSame("Do **this**\n- One", CourseRichText::format("Do **this**\n* One", 100));
    }

    private function publish($draft): void
    {
        $this->post(self::BASE.$draft->id.'/checks')->assertSessionHasNoErrors();
        $this->post(self::BASE.$draft->id.'/submit')->assertSessionHasNoErrors();
        foreach ($draft->lessons()->whereNull('reviewed_at')->get() as $lesson) {
            $this->post(self::BASE.$draft->id.'/lessons/'.$lesson->id.'/review')->assertSessionHasNoErrors();
        }
        $this->post(self::BASE.$draft->id.'/approve', ['confirm_facts' => '1', 'confirm_learner' => '1'])->assertSessionHasNoErrors();
        $this->post(self::BASE.$draft->id.'/publish')->assertSessionHasNoErrors();
    }
}
