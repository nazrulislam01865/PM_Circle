<?php

namespace Tests\Feature\Learning;

use App\Models\LearningCourse;
use App\Models\User;
use App\Services\Learning\CourseLessonProgress;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;
use Inertia\Testing\AssertableInertia as Assert;
use Tests\TestCase;

final class CourseAuthoringImportTest extends TestCase
{
    use \Tests\Concerns\PublishesCourseUpdates;
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->withoutVite();
    }

    private function user(bool $admin = false): User
    {
        return User::factory()->create(['is_admin' => $admin, 'onboarding_step' => 3, 'email_verified_at' => now()]);
    }

    private function course(string $title): array
    {
        $data = json_decode(file_get_contents(resource_path('templates/learning-courses.json')), true, 64, JSON_THROW_ON_ERROR)[0];
        $data['title'] = $title;
        $data['lessons'][0]['video_url'] = 'https://example.com/lesson.mp4';
        $data['lessons'][0]['video_seconds'] = 90;
        $data['lessons'][0]['transcript'] = 'Read alongside the video.';
        return $data;
    }

    private function file(array $courses): UploadedFile
    {
        return UploadedFile::fake()->createWithContent('courses.json', json_encode($courses, JSON_THROW_ON_ERROR));
    }

    public function test_manual_create_persists_all_lesson_content_without_exposing_mcq_answers(): void
    {
        $data = $this->course('Complete authoring test');
        $data['is_published'] = true;
        $data['lessons'][0]['faq'] = [['question' => 'When does Scrum help?', 'answer' => 'When important answers emerge through experience.']];
        $this->actingAs($this->user(true))->post('/pmwayadmin/learning/courses', ['course_payload' => json_encode($data, JSON_THROW_ON_ERROR)])->assertRedirect()->assertSessionHasNoErrors();
        $course = LearningCourse::query()->where('slug', 'complete-authoring-test')->firstOrFail();
        $lesson = $course->lessons[0];
        $question = $course->questions()->sole();
        $this->assertSame($lesson['uid'], $question->lesson_uid);
        $this->assertSame('A', $question->correct_option);
        $this->assertSame($data['lessons'][0]['cue_cards'], $lesson['cue_cards']);
        $this->assertSame($data['lessons'][0]['faq'], $lesson['faq']);
        $this->assertArrayNotHasKey('knowledge_checks', $lesson);
        $this->assertArrayNotHasKey('reference_links', $lesson);
        $this->assertSame($lesson['uid'], $course->resources()->sole()->lesson_uid);
        $member = $this->user();
        DB::table('learning_demo_course_enrollments')->insert(['user_id' => $member->id, 'course_slug' => $course->slug, 'created_at' => now(), 'updated_at' => now()]);
        $url = '/learning/courses/'.$course->slug.'/lessons/1';
        $this->actingAs($member)->get($url)->assertInertia(fn (Assert $page) => $page
            ->where('canRead', true)->where('lesson.video_url', $lesson['video_url'])->where('lesson.body', $lesson['body'])
            ->where('lesson.transcript', $lesson['transcript'])->has('lesson.cue_cards', 3)->has('lesson.faq', 1)->has('questions', 1)
            ->missing('questions.0.correct_option')->missing('questions.0.explanation')->missing('lesson.knowledge_checks')->has('resources', 1));
        $key = app(CourseLessonProgress::class)->lessons($course)[0]['key'];
        $this->postJson($url.'/check', ['lessonKey' => $key, 'question' => $question->id, 'option' => 'A'])->assertOk()->assertJsonPath('correct', true);
    }

    public function test_glossary_can_be_created_edited_removed_and_is_enrollment_scoped(): void
    {
        $data = $this->course('Glossary authoring');
        $data['is_published'] = true;
        $entries = [
            ['term' => 'Framework', 'meaning' => 'A shared structure that guides how people work together.'],
            ['term' => 'Sprint', 'meaning' => 'A fixed period of one month or less in which a Scrum Team works toward a goal and creates a usable result.'],
        ];
        $data['lessons'][0]['glossary'] = $entries;
        $admin = $this->user(true);
        $this->actingAs($admin)->post('/pmwayadmin/learning/courses', ['course_payload' => json_encode($data, JSON_THROW_ON_ERROR)])->assertRedirect()->assertSessionHasNoErrors();
        $course = LearningCourse::query()->where('slug', 'glossary-authoring')->firstOrFail();
        $this->assertSame($entries, $course->lessons[0]['glossary']);
        $key = app(CourseLessonProgress::class)->lessons($course)[0]['key'];
        $member = $this->user();
        $url = '/learning/courses/'.$course->slug.'/lessons/1';
        $this->actingAs($member)->get($url)->assertInertia(fn (Assert $page) => $page->where('canRead', false)->where('preview', true)->has('lesson.glossary', 2));
        DB::table('learning_demo_course_enrollments')->insert(['user_id' => $member->id, 'course_slug' => $course->slug, 'created_at' => now(), 'updated_at' => now()]);
        $this->get($url)->assertInertia(fn (Assert $page) => $page->where('canRead', true)->has('lesson.glossary', 2)->where('lesson.glossary.0.term', 'Framework'));
        $data['lessons'] = $course->lessons;
        $data['lessons'][0]['glossary'][0]['meaning'] = '';
        $this->actingAs($admin)->put('/pmwayadmin/learning/courses/'.$course->id, ['course_payload' => json_encode($data, JSON_THROW_ON_ERROR)])->assertSessionHasErrors('lessons.0.glossary.0.meaning');
        $data['lessons'][0]['glossary'] = [$entries[1]];
        $this->put('/pmwayadmin/learning/courses/'.$course->id, ['course_payload' => json_encode($data, JSON_THROW_ON_ERROR)])->assertRedirect()->assertSessionHasNoErrors();
        $this->assertSame($entries, $course->fresh()->lessons[0]['glossary']);
        $this->publishCourseUpdate($course)->assertSessionHasNoErrors();
        $this->assertSame([$entries[1]], $course->fresh()->lessons[0]['glossary']);
        $this->assertSame($key, app(CourseLessonProgress::class)->lessons($course->fresh())[0]['key']);
        $data['lessons'][0]['glossary'] = [];
        $this->put('/pmwayadmin/learning/courses/'.$course->id, ['course_payload' => json_encode($data, JSON_THROW_ON_ERROR)])->assertRedirect()->assertSessionHasNoErrors();
        $this->publishCourseUpdate($course)->assertSessionHasNoErrors();
        $this->assertSame([], $course->fresh()->lessons[0]['glossary']);
    }

    public function test_lesson_image_upload_and_https_link_remain_enrollment_scoped(): void
    {
        \Illuminate\Support\Facades\Storage::fake('local');
        $data = $this->course('Lesson image authoring');
        $data['is_published'] = true;
        $data['lesson_image_indices'] = [0];
        $admin = $this->user(true);
        $this->actingAs($admin)->post('/pmwayadmin/learning/courses', ['course_payload' => json_encode($data, JSON_THROW_ON_ERROR), 'lesson_images' => [UploadedFile::fake()->image('lesson.png', 100, 100)]])->assertRedirect()->assertSessionHasNoErrors();
        $course = LearningCourse::query()->where('slug', 'lesson-image-authoring')->firstOrFail();
        $path = $course->lessons[0]['image_path'];
        \Illuminate\Support\Facades\Storage::disk('local')->assertExists($path);
        $url = '/learning/courses/'.$course->slug.'/lessons/1';
        $member = $this->user();
        $this->actingAs($member)->get($url)->assertInertia(fn (Assert $page) => $page->where('canRead', false)->where('preview', true)->where('lesson.image_url', $url.'/image')->missing('lesson.image_path'));
        $this->get($url.'/image')->assertOk();
        DB::table('learning_demo_course_enrollments')->insert(['user_id' => $member->id, 'course_slug' => $course->slug, 'created_at' => now(), 'updated_at' => now()]);
        $this->get($url)->assertInertia(fn (Assert $page) => $page->where('lesson.image_url', $url.'/image')->missing('lesson.image_path'));
        $this->get($url.'/image')->assertOk()->assertHeader('Content-Type', 'image/png');
        $data['lessons'] = $course->lessons;
        unset($data['lesson_image_indices']);
        $data['lessons'][0]['image_url'] = 'http://example.com/invalid.png';
        $data['lessons'][0]['image_path'] = null;
        $this->actingAs($admin)->put('/pmwayadmin/learning/courses/'.$course->id, $data)->assertSessionHasErrors('lessons.0.image_url');
        $data['lessons'][0]['image_url'] = 'https://example.com/lesson.png';
        $this->put('/pmwayadmin/learning/courses/'.$course->id, $data)->assertRedirect()->assertSessionHasNoErrors();
        $this->publishCourseUpdate($course)->assertSessionHasNoErrors();
        $this->actingAs($member)->get($url)->assertInertia(fn (Assert $page) => $page->where('lesson.image_url', 'https://example.com/lesson.png')->missing('lesson.image_path'));
        $this->get($url.'/image')->assertNotFound();
    }

    public function test_import_is_admin_only_and_all_courses_are_drafts_until_explicitly_published(): void
    {
        $first = $this->course('Bulk authoring first');
        $first['is_published'] = true;
        $second = $this->course('Bulk authoring second');
        $url = '/pmwayadmin/learning/courses/import';
        $this->actingAs($this->user())->post($url, ['file' => $this->file([$first, $second])])->assertForbidden();
        $this->actingAs($this->user(true))->post($url, ['file' => $this->file([$first, $second])])->assertRedirect('/pmwayadmin/learning/courses?status=draft')->assertSessionHasNoErrors();
        $course = LearningCourse::query()->where('slug', 'bulk-authoring-first')->firstOrFail();
        $this->assertFalse($course->is_published);
        $this->assertDatabaseHas('learning_courses', ['slug' => 'bulk-authoring-second', 'is_published' => false]);
        $this->assertSame(1, $course->questions()->count());
        $this->get('/learning/courses/'.$course->slug)->assertNotFound();
        $this->post($url, ['file' => $this->file([$first])])->assertSessionHasErrors('file');
        $this->patch('/pmwayadmin/learning/courses/'.$course->id.'/publish')->assertRedirect();
        $this->assertTrue($course->fresh()->is_published);
    }

    public function test_invalid_mcq_rejects_the_entire_batch_and_manual_create(): void
    {
        $first = $this->course('Atomic authoring first');
        $second = $this->course('Atomic authoring second');
        $second['lessons'][0]['knowledge_checks'][0]['correct_option'] = 'E';
        $this->actingAs($this->user(true))->post('/pmwayadmin/learning/courses/import', ['file' => $this->file([$first, $second])])->assertSessionHasErrors('courses.1.lessons.0.knowledge_checks.0.correct_option');
        $this->assertDatabaseMissing('learning_courses', ['slug' => 'atomic-authoring-first']);
        $this->assertDatabaseMissing('learning_courses', ['slug' => 'atomic-authoring-second']);
        $this->post('/pmwayadmin/learning/courses', $second)->assertSessionHasErrors('lessons.0.knowledge_checks.0.correct_option');
    }

    public function test_edit_keeps_existing_questions_and_appends_new_ones_to_stable_lesson_uid(): void
    {
        $this->actingAs($this->user(true));
        $data = $this->course('Stable authoring test');
        $this->post('/pmwayadmin/learning/courses', $data)->assertSessionHasNoErrors();
        $course = LearningCourse::query()->where('slug', 'stable-authoring-test')->firstOrFail();
        $original = $course->questions()->sole();
        $question = $data['lessons'][0]['knowledge_checks'][0];
        $question['prompt'] = 'Which approach relies on frequent feedback?';
        $question['correct_option'] = 'B';
        $question['explanation'] = 'Adaptive delivery uses frequent feedback.';
        $data['lessons'] = $course->lessons;
        $data['lessons'][0]['knowledge_checks'] = [$question];
        $this->put('/pmwayadmin/learning/courses/'.$course->id, $data)->assertRedirect()->assertSessionHasNoErrors();
        $this->assertSame(2, $course->questions()->count());
        $this->assertDatabaseHas('learning_course_questions', ['id' => $original->id, 'lesson_uid' => $original->lesson_uid]);
        $this->assertSame($original->lesson_uid, $course->fresh()->lessons[0]['uid']);
    }
}
