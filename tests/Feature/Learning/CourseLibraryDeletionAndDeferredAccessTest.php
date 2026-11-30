<?php

namespace Tests\Feature\Learning;

use App\Models\LearningCourse;
use App\Models\User;
use App\Services\Learning\CourseDraftReview;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

final class CourseLibraryDeletionAndDeferredAccessTest extends TestCase
{
    use RefreshDatabase;

    public function test_legacy_workbook_can_be_saved_without_category_or_access_but_cannot_publish_until_selected(): void
    {
        $this->withoutVite();
        $admin = User::factory()->create(['is_admin' => true, 'onboarding_step' => 3, 'email_verified_at' => now()]);
        $root = '/admin/learning/courses/import';
        $this->actingAs($admin);
        $file = UploadedFile::fake()->createWithContent('course.xlsx', file_get_contents(resource_path('templates/scrum-course-sample.xlsx')));
        $validated = $this->postJson($root.'/validate', ['file' => $file])->assertOk()->assertJsonPath('stats.lessons', 22)->json();
        $url = $this->postJson($root.'/drafts', ['token' => $validated['token']])->assertOk()->json('url');
        $course = LearningCourse::query()->where('slug', 'scrum-foundations-the-2020-scrum-guide')->sole();
        $this->assertNull($course->category);
        $this->assertNull($course->access_tier);
        $this->assertFalse($course->is_published);
        $this->patch('/admin/learning/courses/'.$course->id.'/publish')->assertSessionHasErrors('course');
        $review = app(CourseDraftReview::class);
        $payload = $review->payload($course);
        $revision = $review->fingerprint($payload);
        $saved = $this->postJson($url, ['course_payload' => json_encode($payload), 'revision' => $revision, 'finalize' => false])->assertOk()->json();
        $this->assertNull($course->fresh()->category);
        $this->assertNull($course->fresh()->access_tier);
        $this->postJson($url, ['course_payload' => json_encode($payload), 'revision' => $saved['revision'], 'finalize' => true])->assertUnprocessable()->assertJsonValidationErrors(['category', 'access_tier']);
        $payload['access_tier'] = 'free';
        $this->postJson($url, ['course_payload' => json_encode($payload), 'revision' => $saved['revision'], 'finalize' => true])->assertUnprocessable()->assertJsonValidationErrors('category');
        $payload['category'] = 'Agile & Scrum';
        $saved = $this->postJson($url, ['course_payload' => json_encode($payload), 'revision' => $saved['revision'], 'finalize' => true])->assertOk()->json();
        $this->postJson($saved['url'], ['revision' => $saved['revision']])->assertOk();
        $this->assertTrue($course->fresh()->is_published);
    }

    public function test_course_deletion_is_admin_only_confirmed_and_preserves_enrollment_and_audit(): void
    {
        $this->withoutVite();
        $admin = User::factory()->create(['is_admin' => true, 'onboarding_step' => 3, 'email_verified_at' => now()]);
        $member = User::factory()->create(['is_admin' => false, 'onboarding_step' => 3, 'email_verified_at' => now()]);
        $course = LearningCourse::query()->where('slug', 'agile-scrum-fundamentals')->sole();
        DB::table('learning_demo_course_enrollments')->insert(['user_id' => $member->id, 'course_slug' => $course->slug, 'created_at' => now(), 'updated_at' => now()]);
        $url = '/admin/learning/courses/'.$course->id;
        $this->actingAs($member)->deleteJson($url, ['confirmation' => 'DELETE'])->assertForbidden();
        $this->actingAs($admin)->deleteJson($url, ['confirmation' => 'delete'])->assertUnprocessable();
        $this->deleteJson($url, ['confirmation' => 'DELETE'])->assertOk()->assertJsonPath('deleted', true);
        $this->assertSoftDeleted('learning_courses', ['id' => $course->id]);
        $this->assertDatabaseHas('learning_courses', ['id' => $course->id, 'is_published' => false]);
        $this->assertDatabaseHas('learning_demo_course_enrollments', ['user_id' => $member->id, 'course_slug' => $course->slug]);
        $this->assertDatabaseHas('activity_audit_events', ['actor_id' => $admin->id, 'event' => 'course_deleted', 'subject_id' => $course->id]);
        $this->deleteJson($url, ['confirmation' => 'DELETE'])->assertNotFound();
        $this->actingAs($member)->get('/learning/courses/'.$course->slug)->assertNotFound();
    }
}
