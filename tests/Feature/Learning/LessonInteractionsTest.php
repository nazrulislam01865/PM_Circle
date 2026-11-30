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

    public function test_cues_annotations_and_reviews_are_persistent_and_owner_scoped(): void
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
        $this->postJson($url, [...$key, 'action' => 'review', 'rating' => 3])->assertOk()->assertJsonPath('count', 1);
        $this->postJson($url, [...$key, 'action' => 'review', 'rating' => 5])->assertOk()->assertJsonPath('count', 1)->assertJsonPath('average', 5);
        $this->assertDatabaseCount('learning_lesson_reviews', 1);
        $this->actingAs($other)->postJson($url, [...$key, 'action' => 'edit-note', 'id' => $id, 'body' => 'Unauthorized'])->assertNotFound();
        $this->postJson($url, [...$key, 'action' => 'remove-note', 'id' => $id])->assertNotFound();
        $this->get(str_replace('/interact','',$url))->assertInertia(fn (Assert $page) => $page->has('workspace.annotations', 0));
        $this->actingAs($this->member($course, false))->postJson($url, [...$key, 'action' => 'recommend', 'recommended' => true])->assertForbidden();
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
}
