<?php

namespace Tests\Feature\Learning;

use App\Models\LearningCourse;
use App\Models\User;
use App\Services\Learning\CatalogSettings;
use App\Services\Learning\CourseLessonProgress;
use App\Services\Learning\CourseQuestionImporter;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Inertia\Testing\AssertableInertia as Assert;
use Tests\TestCase;

final class LessonQuestionManagementTest extends TestCase
{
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

    private function course(): LearningCourse
    {
        return LearningCourse::query()->create([
            'slug' => 'lesson-check-test', 'title' => 'Course', 'summary' => 'Summary', 'overview' => 'Overview',
            'category' => 'Project Management', 'level' => 'Beginner', 'minutes' => 30, 'thumbnail' => 1,
            'access_tier' => 'free', 'is_published' => true, 'practice_enabled' => false,
            'objectives' => ['Understand planning'], 'outline' => [['title' => 'Introduction', 'topics' => ['Planning']]],
            'lessons' => [
                ['uid' => (string) Str::uuid(), 'section_title' => 'Introduction', 'topic_title' => 'Planning', 'title' => 'First', 'body' => 'First private lesson', 'faq' => [['question' => 'Why plan?', 'answer' => 'To coordinate.']]],
                ['uid' => (string) Str::uuid(), 'section_title' => 'Introduction', 'topic_title' => 'Planning', 'title' => 'Second', 'body' => 'Second private lesson'],
            ],
        ]);
    }

    private function question(LearningCourse $course, int $lesson, string $code): array
    {
        return [
            'code' => $code, 'section_title' => 'Introduction', 'topic_title' => 'Planning',
            'lesson_uid' => $course->lessons[$lesson]['uid'], 'kind' => 'scenario', 'difficulty' => 'Easy',
            'scenario_text' => 'A new project starts.', 'scenario_video_url' => 'https://example.com/scenario.mp4',
            'prompt' => 'What should you do?', 'options' => ['A' => 'Plan', 'B' => 'Ignore', 'C' => 'Wait', 'D' => 'Cancel'],
            'correct_option' => 'A', 'explanation' => 'Plan the work.', 'is_published' => true,
        ];
    }

    public function test_admin_can_create_lesson_question_and_reject_invalid_targets_and_answers(): void
    {
        $course = $this->course();
        $url = "/pmwayadmin/learning/courses/{$course->id}/questions";
        $data = $this->question($course, 0, 'LESSON-1');
        $this->actingAs($this->user())->post($url, $data)->assertForbidden();
        $this->actingAs($this->user(true))->post($url, $data)->assertRedirect();
        $this->assertDatabaseHas('learning_course_questions', ['lesson_uid' => $data['lesson_uid'], 'prompt' => $data['prompt']]);
        $this->assertTrue(Str::isUuid($course->questions()->sole()->code));
        $this->post($url, [...$data, 'code' => 'INVALID-UID', 'lesson_uid' => (string) Str::uuid()])->assertSessionHasErrors('lesson_uid');
        $this->post($url, [...$data, 'code' => 'INVALID-ANSWER', 'correct_option' => 'E'])->assertSessionHasErrors('correct_option');
        $this->post($url, [...$data, 'code' => 'INVALID-VIDEO', 'scenario_video_url' => 'http://example.com/scenario.mp4'])->assertSessionHasErrors('scenario_video_url');
        $this->assertDatabaseCount('learning_course_questions', 1);
    }

    public function test_shared_question_types_control_course_authoring_without_changing_saved_answers(): void
    {
        $course = $this->course();
        $url = "/pmwayadmin/learning/courses/{$course->id}/questions";
        $this->actingAs($this->user(true));
        $data = [...$this->question($course, 0, 'MULTI'), 'question_type' => 'multiple_choice', 'correct_option' => 'A,B'];
        $this->post($url, $data)->assertSessionHasNoErrors();
        $saved = $course->questions()->sole();
        $type = \App\Models\MasterDataOption::query()->where('category', 'question_type')->where('value', 'multiple_choice')->firstOrFail();
        $this->patch('/pmwayadmin/master-data/'.$type->id, ['label' => 'Choose several', 'sort_order' => 1, 'is_active' => false])->assertSessionHasNoErrors();
        $this->assertNotContains('multiple_choice', \App\Support\Admin\CourseMasterData::values()['question_type']);
        $this->post($url, $data)->assertSessionHasErrors('question_type');
        $this->assertSame('A,B', $saved->fresh()->correct_option);
        $this->patch('/pmwayadmin/master-data/'.$type->id, ['label' => 'Choose several', 'sort_order' => 1, 'is_active' => true])->assertSessionHasNoErrors();
        $this->get('/pmwayadmin/learning/courses/'.$course->id.'/edit?tab=questions')->assertInertia(fn (Assert $page) => $page
            ->where('dropdowns.question_type.0.value', 'multiple_choice')->where('dropdowns.question_type.0.label', 'Choose several'));
    }

    public function test_selected_lesson_import_is_atomic_and_saves_scenario(): void
    {
        $course = $this->course();
        $url = "/pmwayadmin/learning/courses/{$course->id}/questions/import";
        $header = implode(',', CourseQuestionImporter::LEGACY_LESSON_HEADERS);
        $row = 'MCQ-1,,,scenario,Easy,What now?,Plan,Ignore,Wait,Cancel,A,Plan the work.,Yes,Project starts.,https://example.com/scenario.mp4';
        $bad = 'MCQ-2,Introduction,Unknown,scenario,Easy,What now?,Plan,Ignore,Wait,Cancel,A,Plan.,Yes,Project starts.,';
        $this->actingAs($this->user(true));
        $payload = ['lesson_uid' => $course->lessons[0]['uid'], 'publish_all' => false];
        $this->post($url, [...$payload, 'file' => UploadedFile::fake()->createWithContent('questions.csv', "$header\n$row\n$bad\n")])->assertSessionHasErrors('file');
        $this->assertDatabaseCount('learning_course_questions', 0);
        $this->post($url, [...$payload, 'file' => UploadedFile::fake()->createWithContent('questions.csv', "$header\n$row\n")])->assertRedirect();
        $this->assertDatabaseHas('learning_course_questions', ['code' => 'MCQ-1', 'lesson_uid' => $payload['lesson_uid'], 'scenario_text' => 'Project starts.', 'scenario_video_url' => 'https://example.com/scenario.mp4']);
    }

    public function test_lesson_checks_are_scoped_and_do_not_require_timed_practice(): void
    {
        $course = $this->course();
        $first = $course->questions()->create($this->question($course, 0, 'FIRST'));
        $second = $course->questions()->create($this->question($course, 0, 'SECOND'));
        $other = $course->questions()->create($this->question($course, 1, 'OTHER'));
        $course->questions()->create([...$this->question($course, 0, 'DRAFT'), 'is_published' => false]);
        $url = '/learning/courses/'.$course->slug.'/lessons/';
        $this->get($url.'1')->assertInertia(fn (Assert $page) => $page->where('canRead', false)->has('questions', 0)->missing('lesson.faq'));
        $member = $this->user();
        DB::table('learning_demo_course_enrollments')->insert(['user_id' => $member->id, 'course_slug' => $course->slug, 'created_at' => now(), 'updated_at' => now()]);
        $this->actingAs($member)->get($url.'1')->assertInertia(fn (Assert $page) => $page->has('questions', 2)->where('questions.0.id', $first->id)->where('questions.1.id', $second->id)->missing('questions.0.correctOption')->missing('questions.0.correct_option')->missing('questions.0.explanation')->where('lesson.faq.0.question', 'Why plan?'));
        $keys = array_column(app(CourseLessonProgress::class)->lessons($course), 'key');
        $this->postJson($url.'1/check', ['lessonKey' => $keys[0], 'question' => $first->id, 'option' => 'B'])->assertOk()->assertJsonPath('correct', false)->assertJsonPath('correctOption', 'A');
        $this->postJson($url.'1/check', ['lessonKey' => $keys[0], 'question' => $other->id, 'option' => 'A'])->assertNotFound();
        $this->postJson($url.'2/check', ['lessonKey' => $keys[1], 'question' => $first->id, 'option' => 'A'])->assertNotFound();
    }

    public function test_catalog_settings_are_admin_only_and_reach_both_catalogs(): void
    {
        $url = '/pmwayadmin/learning/courses/catalog-settings';
        $settings = [...CatalogSettings::DEFAULTS, 'title' => 'Browse professional courses', 'starting_enabled' => false, 'topics_enabled' => false];
        $member = $this->user();
        $this->actingAs($member)->put($url, $settings)->assertForbidden();
        $this->actingAs($this->user(true))->put($url, $settings)->assertRedirect();
        $this->get('/learning')->assertInertia(fn (Assert $page) => $page->where('catalogSettings.title', $settings['title'])->where('catalogSettings.starting_enabled', false));
        $this->actingAs($member)->get('/dashboard/learning')->assertInertia(fn (Assert $page) => $page->where('catalogSettings.topics_enabled', false));
    }
    public function test_option_explanations_are_saved_and_revealed_only_after_a_check(): void
    {
        $course = $this->course();
        $url = "/pmwayadmin/learning/courses/{$course->id}/questions";
        $data = [...$this->question($course, 0, 'unused'), 'option_explanations' => ['B'=>'Unique reason for B', 'C'=>'Unique reason for C', 'D'=>'Unique reason for D']];
        $this->actingAs($this->user(true))->post($url, [...$data, 'option_explanations'=>['B'=>'Unique reason for B','D'=>'Unique reason for D']])->assertSessionHasErrors('option_explanations.C');
        $this->post($url, $data)->assertSessionHasNoErrors()->assertRedirect();
        $question = $course->questions()->sole();
        $this->assertSame($data['option_explanations'], $question->option_explanations);
        $member = $this->user();
        DB::table('learning_demo_course_enrollments')->insert(['user_id'=>$member->id,'course_slug'=>$course->slug,'created_at'=>now(),'updated_at'=>now()]);
        $lessonUrl = '/learning/courses/'.$course->slug.'/lessons/1';
        $this->actingAs($member)->get($lessonUrl)->assertInertia(fn (Assert $page) => $page->missing('questions.0.optionExplanations')->missing('questions.0.option_explanations'));
        $key = app(CourseLessonProgress::class)->lessons($course)[0]['key'];
        $this->postJson($lessonUrl.'/check', ['lessonKey'=>$key,'question'=>$question->id,'option'=>'C'])->assertOk()->assertJsonPath('optionExplanations.B', 'Unique reason for B')->assertJsonPath('optionExplanations.C','Unique reason for C')->assertJsonPath('optionExplanations.D','Unique reason for D');
    }

    public function test_new_question_csv_import_preserves_individual_explanations_without_manual_id(): void
    {
        $course = $this->course();
        $url = "/pmwayadmin/learning/courses/{$course->id}/questions/import";
        $header = implode(',', CourseQuestionImporter::HEADERS);
        $row = 'Introduction,Planning,question,Easy,single_choice,What now?,Plan,Ignore,Wait,Cancel,A,Plan the work.,,Yes,,Reason B,Reason C,Reason D';
        $this->actingAs($this->user(true))->post($url, ['lesson_uid'=>$course->lessons[0]['uid'],'publish_all'=>false,'file'=>UploadedFile::fake()->createWithContent('questions.csv', "$header\n$row\n")])->assertSessionHasNoErrors()->assertRedirect();
        $question = $course->questions()->sole();
        $this->assertSame(['B'=>'Reason B','C'=>'Reason C','D'=>'Reason D'],$question->option_explanations);
        $this->assertStringStartsWith('course-', $question->code);
    }

    public function test_course_section_copy_is_editable_without_replacing_record_owned_media_access_or_content(): void
    {
        $settings = app(CatalogSettings::class);
        $settings->save([...CatalogSettings::DEFAULTS, 'detail_button' => 'Historic CTA']);
        $course = $this->course();
        $course->update(['cover_path' => 'learning/course-covers/record.jpg', 'presentation' => ['audience' => 'Project coordinators']]);
        $url = '/pmwayadmin/learning/courses/catalog-settings';
        $admin = $this->user(true);
        $this->actingAs($admin)->get($url)->assertInertia(fn (Assert $page) => $page->missing('settings.detail_button')->has('sections'));
        $edits = [...$settings->get(), 'filter_title' => 'Narrow your search', 'audience_title' => 'Intended learners', 'detail_button' => 'Ignored stale option'];
        $this->put($url, [...$edits, 'audience_title' => str_repeat('x', 121)])->assertSessionHasErrors('audience_title');
        $this->put($url, $edits)->assertSessionHasNoErrors()->assertRedirect();
        $this->assertSame('Historic CTA', $settings->get()['detail_button']);

        $this->app['auth']->forgetGuards();
        $this->get('/learning')->assertInertia(fn (Assert $page) => $page->where('catalogSettings.filter_title', 'Narrow your search'));
        $this->get('/learning/courses/'.$course->slug)->assertInertia(fn (Assert $page) => $page
            ->where('catalogSettings.audience_title', 'Intended learners')
            ->where('course.title', $course->title)->where('course.accessTier', 'free')
            ->where('course.presentation.audience', 'Project coordinators')
            ->where('course.coverUrl', fn ($url) => str_ends_with($url, '/learning/course-covers/record.jpg'))
            ->where('enrolled', false)->where('course.lessons.0.body', null));
    }


    public function test_catalog_artwork_uses_course_permission_and_real_assets_keep_priority(): void
    {
        $disk = \Illuminate\Support\Facades\Storage::fake('public');
        $url = '/pmwayadmin/learning/courses/catalog-settings';
        $this->actingAs($this->user(false))->put($url, CatalogSettings::DEFAULTS)->assertForbidden();
        $this->actingAs($this->user(true));
        $this->put($url, [...CatalogSettings::DEFAULTS,'fallback_cover_file'=>UploadedFile::fake()->create('notes.txt',1,'text/plain')])->assertSessionHasErrors('fallback_cover_file');
        $file = UploadedFile::fake()->image('cover.jpg',80,40);
        $icon = UploadedFile::fake()->image('book.png',48,48);
        $this->post($url, [...CatalogSettings::DEFAULTS,'_method'=>'put','fallback_cover_file'=>$file,'fallback_icon_file'=>$icon])->assertRedirect()->assertSessionHasNoErrors();
        $settings = app(CatalogSettings::class);
        $disk->assertExists('page-sections/courses/'.$file->hashName());
        $this->assertStringEndsWith($icon->hashName(), $settings->get()['fallback_icon']);
        $this->get('/learning')->assertInertia(fn (Assert $p) => $p->where('catalogSettings.fallback_cover',fn ($s)=>str_ends_with($s,$file->hashName())));
        $this->put($url, [...CatalogSettings::DEFAULTS,'fallback_icon_remove'=>true])->assertSessionHasNoErrors();
        $this->assertSame('', $settings->get()['fallback_icon']);
        $this->assertStringEndsWith($file->hashName(), $settings->get()['fallback_cover']);
    }

}
