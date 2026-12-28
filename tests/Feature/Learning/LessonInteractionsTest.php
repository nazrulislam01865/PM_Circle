<?php

namespace Tests\Feature\Learning;

use App\Jobs\CheckLessonContribution;
use App\Models\LearningCourse;
use App\Models\User;
use App\Services\Learning\CourseLessonProgress;
use App\Services\Learning\LessonInteractions;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Queue;
use Illuminate\Support\Str;
use Inertia\Testing\AssertableInertia as Assert;
use Tests\TestCase;

final class LessonInteractionsTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->withoutVite();
    }

    private function course(): LearningCourse
    {
        return LearningCourse::query()->create([
            'slug' => 'lesson-interactions', 'title' => 'Course', 'summary' => 'Summary', 'overview' => 'Overview',
            'category' => 'Project Management', 'level' => 'Beginner', 'minutes' => 30, 'thumbnail' => 1,
            'access_tier' => 'free', 'is_published' => true, 'certificate_enabled' => true,
            'objectives' => ['Understand planning'], 'outline' => [['title' => 'Introduction', 'topics' => ['Planning']]],
            'lessons' => [['uid' => (string) Str::uuid(), 'title' => 'First', 'body' => 'Learn planning.',
                'cue_cards' => [['question' => 'Why plan?', 'answer' => 'To coordinate.']]]],
        ]);
    }

    private function member(LearningCourse $course, bool $enrolled = true): User
    {
        $user = User::factory()->create(['is_admin' => false, 'onboarding_step' => 3, 'email_verified_at' => now()]);
        if ($enrolled) DB::table('learning_demo_course_enrollments')->insert(['user_id' => $user->id, 'course_slug' => $course->slug, 'created_at' => now(), 'updated_at' => now()]);
        return $user;
    }

    private function question(LearningCourse $course, string $code): \App\Models\LearningCourseQuestion
    {
        return $course->questions()->create([
            'code' => $code, 'section_title' => 'Introduction', 'topic_title' => 'Planning',
            'lesson_uid' => $course->lessons[0]['uid'], 'kind' => 'scenario', 'difficulty' => 'Easy',
            'prompt' => 'What should you do?', 'options' => ['A' => 'Plan', 'B' => 'Wait', 'C' => 'Ignore', 'D' => 'Cancel'],
            'correct_option' => 'A', 'explanation' => 'Plan the work.', 'is_published' => true,
        ]);
    }

    public function test_completion_requires_all_current_questions_checked_even_when_incorrect(): void
    {
        $course = $this->course();
        $first = $this->question($course, 'FIRST');
        $second = $this->question($course, 'SECOND');
        $member = $this->member($course);
        $lesson = app(CourseLessonProgress::class)->lessons($course)[0];
        $url = '/learning/courses/'.$course->slug.'/lessons/1';
        $key = ['lessonKey' => $lesson['key']];
        $this->actingAs($member)->postJson($url.'/complete', $key)->assertUnprocessable();
        $this->postJson($url.'/check', [...$key, 'question' => $first->id, 'option' => 'B'])->assertOk()->assertJsonPath('correct', false);
        $this->get($url)->assertInertia(fn (Assert $page) => $page->where('workspace.checked.'.$first->id.'.selected', 'B')->missing('workspace.checked.'.$second->id));
        $this->postJson($url.'/complete', $key)->assertUnprocessable();
        $this->postJson($url.'/check', [...$key, 'question' => $second->id, 'option' => 'A'])->assertOk();
        $second->update(['explanation' => 'Updated explanation.']);
        $this->postJson($url.'/complete', $key)->assertUnprocessable();
        $this->postJson($url.'/check', [...$key, 'question' => $second->id, 'option' => 'A'])->assertOk();
        $this->postJson($url.'/complete', $key)->assertOk()->assertJsonPath('percent', 100);
        $this->postJson($url.'/complete', $key)->assertOk();
        $this->assertDatabaseCount('learning_course_certificates', 1);
    }

    public function test_reader_outline_and_certificate_review_keep_existing_member_boundaries(): void
    {
        $course = $this->course();
        $course->update(['lessons' => [[...$course->lessons[0], 'read_minutes' => 7]]]);
        $owner = $this->member($course);
        $nonOwner = $this->member($course, false);
        $lesson = app(CourseLessonProgress::class)->lessons($course)[0];
        $url = '/learning/courses/'.$course->slug.'/lessons/1';

        $this->actingAs($nonOwner)->get($url)
            ->assertInertia(fn (Assert $page) => $page->where('canRead', false)->where('preview', true)->where('progress.lessons.0.readMinutes', null)->where('lesson.body', $course->lessons[0]['body']));
        $this->actingAs($owner)->get($url)
            ->assertInertia(fn (Assert $page) => $page->where('canRead', true)->where('progress.lessons.0.readMinutes', 7));
        $this->postJson($url.'/complete', ['lessonKey' => $lesson['key']])->assertOk();
        $reference = DB::table('learning_course_certificates')->where('user_id', $owner->id)->value('reference');
        $certificate = '/dashboard/learning/certificates/'.$reference;
        $this->get($certificate)->assertInertia(fn (Assert $page) => $page->where('reviewSlug', $course->slug));

        $course->update(['is_published' => false]);
        $this->get($certificate)->assertInertia(fn (Assert $page) => $page->where('reviewSlug', null));
        $this->actingAs($nonOwner)->get($certificate)->assertNotFound();
    }

    public function test_knowledge_reset_is_persistent_idempotent_and_scoped_to_the_current_lesson(): void
    {
        $course = $this->course();
        $course->update(['lessons' => [...$course->lessons, ['uid' => (string) Str::uuid(), 'title' => 'Second', 'body' => 'More planning.']]]);
        $first = $this->question($course, 'FIRST');
        $second = $this->question($course, 'SECOND');
        $otherQuestion = $this->question($course, 'OTHER');
        $otherQuestion->update(['lesson_uid' => $course->lessons[1]['uid']]);
        $member = $this->member($course);
        $other = $this->member($course);
        [$lesson, $otherLesson] = app(CourseLessonProgress::class)->lessons($course);
        $url = '/learning/courses/'.$course->slug.'/lessons/1';
        $key = ['lessonKey' => $lesson['key']];
        $reset = [...$key, 'action' => 'reset-checks'];
        $this->actingAs($member)->postJson($url.'/check', [...$key, 'question' => $first->id, 'option' => 'B'])->assertOk();
        $this->postJson($url.'/check', [...$key, 'question' => $second->id, 'option' => 'A'])->assertOk();
        $this->actingAs($other)->postJson($url.'/check', [...$key, 'question' => $first->id, 'option' => 'A'])->assertOk();
        $this->actingAs($member)->postJson('/learning/courses/'.$course->slug.'/lessons/2/check', ['lessonKey' => $otherLesson['key'], 'question' => $otherQuestion->id, 'option' => 'A'])->assertOk();
        $this->postJson($url.'/interact', [...$reset, 'lessonKey' => str_repeat('0', 64)])->assertStatus(409);
        $this->actingAs($this->member($course, false))->postJson($url.'/interact', $reset)->assertForbidden();
        $this->actingAs($member)->postJson($url.'/interact', $reset)->assertOk();
        $this->postJson($url.'/interact', $reset)->assertOk();
        $this->assertDatabaseMissing('learning_lesson_checks', ['user_id' => $member->id, 'lesson_key' => $lesson['key']]);
        $this->assertDatabaseHas('learning_lesson_checks', ['user_id' => $other->id, 'lesson_key' => $lesson['key']]);
        $this->assertDatabaseHas('learning_lesson_checks', ['user_id' => $member->id, 'lesson_key' => $otherLesson['key']]);
        $this->get($url)->assertInertia(fn (Assert $page) => $page->has('workspace.checked', 0));
        $this->postJson($url.'/complete', $key)->assertUnprocessable();
        $this->postJson($url.'/check', [...$key, 'question' => $first->id, 'option' => 'A'])->assertOk()->assertJsonPath('correct', true);
        $this->postJson($url.'/check', [...$key, 'question' => $second->id, 'option' => 'A'])->assertOk();
        $this->postJson($url.'/complete', $key)->assertOk();
        $this->postJson($url.'/interact', $reset)->assertOk();
        $this->assertNotNull(DB::table('learning_course_lesson_progress')->where(['user_id' => $member->id, 'course_id' => $course->id, 'lesson_key' => $lesson['key']])->value('completed_at'));
    }

    public function test_cues_and_annotations_are_persistent_and_owner_scoped(): void
    {
        $course = $this->course();
        $member = $this->member($course); $other = $this->member($course);
        $lesson = app(CourseLessonProgress::class)->lessons($course)[0];
        $card = app(LessonInteractions::class)->cards($lesson)[0];
        $url = '/learning/courses/'.$course->slug.'/lessons/1/interact';
        $key = ['lessonKey' => $lesson['key']];
        $this->actingAs($member)->postJson($url, [...$key, 'action' => 'cue', 'card' => $card['key'], 'result' => 'tried'])->assertOk();
        $this->postJson($url, [...$key, 'action' => 'cue', 'card' => $card['key'], 'result' => 'tried'])->assertOk();
        $this->assertDatabaseCount('learning_lesson_cues', 1);
        $this->postJson($url, [...$key, 'action' => 'annotation', 'kind' => 'highlight', 'start' => 0, 'quote' => 'Wrong'])->assertUnprocessable();
        $id = $this->postJson($url, [...$key, 'action' => 'annotation', 'kind' => 'note', 'start' => 0, 'quote' => 'Learn', 'body' => 'Private'])->assertOk()->json('annotations.0.id');
        $this->actingAs($other)->postJson($url, [...$key, 'action' => 'edit-note', 'id' => $id, 'body' => 'Unauthorized'])->assertNotFound();
        $this->postJson($url, [...$key, 'action' => 'remove-note', 'id' => $id])->assertNotFound();
        $this->get(str_replace('/interact','',$url))->assertInertia(fn (Assert $page) => $page->has('workspace.annotations', 0));
        $this->actingAs($this->member($course, false))->postJson($url, [...$key, 'action' => 'recommend', 'recommended' => true])->assertForbidden();
    }

    public function test_lesson_review_actions_are_retired_and_historical_ratings_are_not_merged(): void
    {
        $course = $this->course();
        $member = $this->member($course);
        $lesson = app(CourseLessonProgress::class)->lessons($course)[0];
        $url = '/learning/courses/'.$course->slug.'/lessons/1';
        $key = ['lessonKey' => $lesson['key']];
        DB::table('learning_lesson_reviews')->insert(['course_id' => $course->id, 'lesson_ref' => LessonInteractions::reference($lesson), 'user_id' => $member->id, 'rating' => 2, 'body' => 'Historical', 'status' => 'approved', 'version' => (string) Str::uuid(), 'created_at' => now(), 'updated_at' => now()]);
        $this->actingAs($member)->get($url)->assertInertia(fn (Assert $page) => $page->missing('workspace.reviews'));
        foreach (['review', 'delete-review', 'reviews'] as $action) {
            $this->postJson($url.'/interact', [...$key, 'action' => $action, 'rating' => 5])->assertStatus(410);
        }
        $this->assertDatabaseHas('learning_lesson_reviews', ['user_id' => $member->id, 'rating' => 2]);
        $this->assertSame(0, $course->reviews()->count());
        $this->post('/learning/courses/'.$course->slug.'/reviews', ['rating' => 5])->assertRedirect();
        $this->get('/learning/courses/'.$course->slug)->assertInertia(fn (Assert $page) => $page->where('course.reviewCount', 1)->where('course.rating', 5));
    }

    public function test_lesson_course_engagement_uses_course_actions_and_private_own_review(): void
    {
        $course = $this->course();
        $member = $this->member($course);
        $other = $this->member($course);
        $courseUrl = '/learning/courses/'.$course->slug;
        $lessonUrl = $courseUrl.'/lessons/1';

        $this->actingAs($member)->get($lessonUrl)->assertInertia(fn (Assert $page) => $page
            ->where('engagement.saved', false)->where('engagement.recommended', false)
            ->where('engagement.ownReview', null)->where('course.reviewCount', 0));
        $this->from($lessonUrl)->post($courseUrl.'/save')->assertRedirect($lessonUrl);
        $this->from($lessonUrl)->put($courseUrl.'/recommendation', ['recommended' => true])->assertRedirect($lessonUrl);
        $this->from($lessonUrl)->post($courseUrl.'/reviews', ['operation' => 'add', 'rating' => 4, 'body' => 'Useful course.'])->assertRedirect($lessonUrl);
        $this->get($lessonUrl)->assertInertia(fn (Assert $page) => $page
            ->where('engagement.saved', true)->where('engagement.recommended', true)
            ->where('engagement.recommendCount', 1)->where('course.reviewCount', 1)
            ->where('engagement.ratingDistribution', [0, 0, 0, 1, 0])->where('engagement.ownReview.rating', 4));
        $this->get($courseUrl)->assertInertia(fn (Assert $page) => $page
            ->where('saved', true)->where('recommended', true)->where('ownReview.rating', 4));
        $this->actingAs($other)->get($lessonUrl)->assertInertia(fn (Assert $page) => $page
            ->where('engagement.saved', false)->where('engagement.recommended', false)
            ->where('engagement.ownReview', null)->where('engagement.recommendCount', 1));
        $this->actingAs($this->member($course, false))->get($lessonUrl)->assertInertia(fn (Assert $page) => $page
            ->where('canRead', false)->missing('engagement'));
    }

    public function test_discussion_moderation_visibility_and_thread_scope(): void
    {
        Queue::fake([CheckLessonContribution::class]);
        $course = $this->course();
        $member = $this->member($course); $other = $this->member($course);
        $lesson = app(CourseLessonProgress::class)->lessons($course)[0];
        $url = '/learning/courses/'.$course->slug.'/lessons/1/interact';
        $key = ['lessonKey' => $lesson['key']];
        $id = $this->actingAs($member)->postJson($url, [...$key, 'action' => 'comment', 'body' => 'Private pending comment'])->assertOk()->assertJsonPath('items.0.status', 'approved')->json('items.0.id');
        Queue::assertNotPushed(CheckLessonContribution::class);
        DB::table('learning_lesson_comments')->where('id', $id)->update(['status' => 'restricted']);
        $this->actingAs($other)->postJson($url, [...$key, 'action' => 'discussion'])->assertOk()->assertJsonCount(0, 'items');
        $this->postJson($url, [...$key, 'action' => 'comment', 'body' => 'Reply', 'parent' => $id])->assertNotFound();
        DB::table('learning_lesson_comments')->where('id', $id)->update(['status' => 'approved']);
        $this->postJson($url, [...$key, 'action' => 'comment', 'body' => 'Reply', 'parent' => $id])->assertOk()->assertJsonPath('items.1.parent', $id);
        $this->postJson($url, [...$key, 'action' => 'annotation', 'kind' => 'discussion', 'comment' => $id])->assertOk()->assertJsonPath('annotations.0.quote', 'Private pending comment');
        $this->postJson($url, [...$key, 'action' => 'annotation', 'kind' => 'discussion', 'comment' => $id])->assertOk()->assertJsonCount(1, 'annotations');
    }
    public function test_my_learning_cue_cards_are_separate_and_removal_is_private(): void
    {
        $course = $this->course();
        $owner = $this->member($course);
        $other = $this->member($course);
        $lesson = app(CourseLessonProgress::class)->lessons($course)[0];
        $card = app(LessonInteractions::class)->cards($lesson)[0];
        $url = '/learning/courses/'.$course->slug.'/lessons/1/interact';
        $load = '/learning/my-learning?view=notes';
        $payload = ['lessonKey' => $lesson['key'], 'action' => 'cue', 'card' => $card['key']];
        $this->actingAs($owner)->postJson($url, [...$payload, 'result' => 'tried'])->assertOk();
        $this->actingAs($other)->postJson($url, [...$payload, 'result' => 'tried'])->assertOk();
        $this->get($load)->assertInertia(fn (Assert $page) => $page->has('readingLibrary.items', 1)
            ->where('readingLibrary.items.0.source', 'cue')->where('readingLibrary.items.0.cardKey', $card['key'])
            ->where('readingLibrary.items.0.quote', 'Why plan?')->where('readingLibrary.items.0.body', 'To coordinate.'));
        $this->postJson($url, [...$payload, 'result' => 'remove'])->assertOk()->assertJsonPath('dueAt', null);
        $this->get($load)->assertInertia(fn (Assert $page) => $page->has('readingLibrary.items', 0));
        $this->actingAs($owner)->get($load)->assertInertia(fn (Assert $page) => $page->has('readingLibrary.items', 1));
    }

    public function test_reading_library_requires_ownership_enrollment_and_publication(): void
    {
        $course = $this->course();
        $owner = $this->member($course);
        $other = $this->member($course);
        $progress = app(CourseLessonProgress::class);
        $key = $progress->lessons($course)[0]['key'];
        $progress->saveNotes($owner, $course, $key, 'Owner note');
        $progress->saveNotes($other, $course, $key, 'Other note');
        $url = '/learning/my-learning';
        $this->get($url.'?view=notes')->assertInertia(fn (Assert $p) => $p
            ->where('isMember', false)->where('readingLibrary', null));
        $this->actingAs($owner)->get($url)->assertInertia(fn (Assert $p) => $p->where('readingLibrary', null));
        $this->get($url.'?view=notes')->assertInertia(fn (Assert $p) => $p
            ->has('readingLibrary.items', 1)->where('readingLibrary.items.0.body', 'Owner note')
            ->where('readingLibrary.items.0.position', 1)->where('readingLibrary.more', false));
        $course->update(['is_published' => false]);
        $this->get($url.'?view=notes')->assertInertia(fn (Assert $p) => $p->has('readingLibrary.items', 0));
        $course->update(['is_published' => true]);
        DB::table('learning_demo_course_enrollments')->where('user_id', $owner->id)->delete();
        $this->get($url.'?view=notes')->assertInertia(fn (Assert $p) => $p->has('readingLibrary.items', 0));
    }

    public function test_all_notes_contains_only_the_members_notes_across_the_current_course(): void
    {
        $course = $this->course();
        $course->update(['lessons' => [...$course->lessons, ['uid' => (string) Str::uuid(), 'title' => 'Second', 'body' => 'More planning.']]]);
        $member = $this->member($course);
        $other = $this->member($course);
        $progress = app(CourseLessonProgress::class);
        [$first, $second] = $progress->lessons($course);
        $progress->saveNotes($member, $course, $first['key'], 'My first note');
        $progress->saveNotes($member, $course, $second['key'], 'My second note');
        $progress->saveNotes($other, $course, $second['key'], 'Another member private note');
        $url = '/learning/courses/'.$course->slug.'/lessons/1/interact';
        $body = ['lessonKey'=>$first['key'], 'action'=>'all-notes'];
        $this->actingAs($member)->postJson($url, $body)->assertOk()->assertJsonCount(2, 'lessons')
            ->assertJsonPath('lessons.0.note', 'My first note')->assertJsonPath('lessons.1.note', 'My second note')
            ->assertJsonMissing(['note'=>'Another member private note']);
        $this->actingAs($this->member($course, false))->postJson($url, $body)->assertForbidden();
    }
}
