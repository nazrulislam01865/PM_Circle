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

final class CourseWorkbookImportTest extends TestCase
{
    use RefreshDatabase;

    public function test_excel_import_review_publish_and_lesson_feedback(): void
    {
        $this->withoutVite();
        $file = fn () => UploadedFile::fake()->createWithContent('courses.xlsx', file_get_contents(base_path('tests/Fixtures/learning/course-workbook.xlsx')));
        $admin = User::factory()->create(['is_admin'=>true,'onboarding_step'=>3,'email_verified_at'=>now()]);
        $member = User::factory()->create(['is_admin'=>false,'onboarding_step'=>3,'email_verified_at'=>now()]);
        $this->actingAs($member)->post('/pmwayadmin/learning/courses/import',['file'=>$file()])->assertForbidden();
        $this->actingAs($admin)->post('/pmwayadmin/learning/courses/import',['file'=>$file()])->assertRedirect('/pmwayadmin/learning/courses?status=draft')->assertSessionHasNoErrors();
        $course = LearningCourse::query()->where('slug','workbook-integration-qa')->firstOrFail();
        $this->assertFalse($course->is_published);
        $this->assertCount(2,$course->lessons[0]['reading_sections']);
        $this->assertSame('qa-course', $course->presentation['source_course_id']);
        $this->assertSame('qa-module', $course->outline[0]['module_id']);
        $this->assertSame('qa-module', $course->lessons[0]['module_id']);
        $this->assertSame('qa-lesson', $course->lessons[0]['lesson_id']);
        $this->assertSame('mixed', $course->lessons[0]['lesson_type']);
        $this->assertSame('Text reference', $course->lessons[0]['reference_citations'][0]['source_title']);
        $this->assertSame($course->lessons[0]['uid'], $course->questions()->sole()->lesson_uid);
        $this->assertCount(1,$course->lessons[0]['cue_cards']);
        $this->assertSame('Module description',$course->outline[0]['summary']);
        $this->assertSame('Source credit for QA',$course->presentation['source_attribution']);
        $this->assertStringContainsString('Text reference',$course->lessons[0]['references']);
        $this->assertSame(1,$course->resources()->count());
        $this->assertSame(['question'=>'What should you do?', 'answer'=>'Inspect the result.'], $course->lessons[0]['practice_scenario']);
        $question = $course->questions()->sole();
        $this->assertSame(2,$question->revisit_section_order);
        $this->assertSame('Incorrect explanation',$question->incorrect_feedback);
        $this->post('/pmwayadmin/learning/courses/import',['file'=>$file()])->assertSessionHasErrors('file');
        $this->patch('/pmwayadmin/learning/courses/'.$course->id.'/publish')->assertRedirect();
        DB::table('learning_demo_course_enrollments')->insert(['user_id'=>$member->id,'course_slug'=>$course->slug,'created_at'=>now(),'updated_at'=>now()]);
        $url='/learning/courses/'.$course->slug.'/lessons/1';
        $this->actingAs($member)->get($url)->assertInertia(fn(Assert $page)=>$page->where('canRead',true)->has('lesson.reading_sections',2)->where('lesson.practice_scenario.question','What should you do?')->missing('lesson.practice_scenario.answer')->where('progress.lessons.0.moduleId','qa-module')->has('progress.lessons.0.readingHeadings',2)->where('lesson.video_url','https://example.com/qa.mp4')->missing('questions.0.correct_option')->missing('questions.0.incorrect_feedback')->missing('lesson.knowledge_checks'));
        $key=app(CourseLessonProgress::class)->lessons($course->fresh())[0]['key'];
        $this->postJson($url.'/check',['lessonKey'=>$key,'question'=>$question->id,'option'=>'A'])->assertOk()->assertJsonPath('correct',false)->assertJsonPath('explanation','Incorrect explanation')->assertJsonPath('revisitSectionOrder',2);
    }
}
