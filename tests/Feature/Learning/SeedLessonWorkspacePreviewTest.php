<?php

namespace Tests\Feature\Learning;

use App\Models\LearningCourse;
use App\Models\User;
use App\Services\Learning\CourseLessonProgress;
use App\Services\Learning\LessonInteractions;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Inertia\Testing\AssertableInertia as Assert;
use Tests\TestCase;

final class SeedLessonWorkspacePreviewTest extends TestCase
{
    use RefreshDatabase;

    public function test_demo_courses_are_populated_without_overwriting_existing_data(): void
    {
        $this->withoutVite();
        $member = User::factory()->create(['onboarding_step' => 3, 'is_admin' => false, 'email_verified_at' => now()]);
        $other = User::factory()->create(['onboarding_step' => 3, 'is_admin' => false, 'email_verified_at' => now()]);
        $original = LearningCourse::query()->where('slug', 'pmp-exam-preparation')->firstOrFail()->lessons;
        $this->artisan('learning:seed-workspace-preview', ['email' => $member->email])->assertSuccessful();
        $course = LearningCourse::query()->where('slug', 'workspace-demo-project-foundations')->firstOrFail();
        $lesson = app(CourseLessonProgress::class)->lessons($course)[0];
        $this->assertCount(6, app(LessonInteractions::class)->cards($lesson));
        $this->assertEquals(3, $course->questions()->where('lesson_uid', $lesson['uid'])->count());
        $this->assertSame('/demo/learning/delivery-approaches.mp4', $lesson['video_url']);
        $this->assertFileExists(public_path('demo/learning/delivery-approaches.mp4'));
        $this->assertSame($original, LearningCourse::query()->where('slug', 'pmp-exam-preparation')->firstOrFail()->lessons);
        $this->assertDatabaseCount('learning_lesson_comments', 18);
        $this->assertDatabaseCount('learning_lesson_reviews', 0);
        $this->assertDatabaseCount('learning_course_reviews', 6);
        $this->assertDatabaseCount('learning_lesson_recommendations', 12);
        $this->assertDatabaseCount('learning_lesson_cues', 6);
        $this->assertDatabaseCount('learning_lesson_annotations', 6);
        $this->assertDatabaseCount('learning_course_lesson_progress', 0);
        $this->assertDatabaseCount('learning_course_certificates', 0);
        $this->assertDatabaseMissing('learning_demo_course_enrollments', ['user_id' => $other->id]);
        $this->actingAs($member)->get('/learning/courses/'.$course->slug.'/lessons/1')->assertInertia(fn (Assert $page) => $page
            ->where('canRead', true)->has('questions', 3)->has('workspace.cards', 6)
            ->where('workspace.discussion.count', 3)->missing('workspace.reviews')->has('workspace.annotations', 2));
        DB::table('learning_lesson_annotations')->where('user_id', $member->id)->where('course_id', $course->id)->delete();
        $this->artisan('learning:seed-workspace-preview', ['email' => $member->email])->assertSuccessful();
        $this->assertDatabaseCount('learning_lesson_annotations', 4);
        $this->assertDatabaseCount('learning_lesson_comments', 18);
        $this->assertDatabaseCount('learning_lesson_reviews', 0);
        $this->assertDatabaseCount('learning_course_reviews', 6);
        $this->assertSame($lesson['key'], app(CourseLessonProgress::class)->lessons($course->fresh())[0]['key']);
        $reading = LearningCourse::query()->where('slug', 'workspace-demo-agile-scrum')->firstOrFail();
        $this->assertEmpty($reading->lessons[0]['video_url'] ?? null);
    }

    public function test_preview_command_refuses_production_and_admin_accounts(): void
    {
        $admin = User::factory()->create(['onboarding_step' => 3, 'is_admin' => true]);
        $this->artisan('learning:seed-workspace-preview', ['email' => $admin->email])->assertFailed();
        $member = User::factory()->create(['onboarding_step' => 3, 'is_admin' => false]);
        $original = app()->environment();
        try {
            app()->instance('env', 'production');
            $this->artisan('learning:seed-workspace-preview', ['email' => $member->email])->assertFailed();
        } finally {
            app()->instance('env', $original);
        }
        $this->assertDatabaseMissing('learning_courses', ['slug' => 'workspace-demo-project-foundations']);
    }
}
