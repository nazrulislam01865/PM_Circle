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
        $root = '/pmwayadmin/learning/courses/import';
        $this->actingAs($admin);
        $file = UploadedFile::fake()->createWithContent('course.xlsx', file_get_contents(resource_path('templates/scrum-course-sample.xlsx')));
        $validated = $this->postJson($root.'/validate', ['file' => $file])->assertOk()->assertJsonPath('stats.lessons', 22)->assertJsonPath('stats.practiceScenarios', 22)->json();
        $url = $this->postJson($root.'/drafts', ['token' => $validated['token']])->assertOk()->json('url');
        $course = LearningCourse::query()->where('slug', 'scrum-foundations-the-2020-scrum-guide')->sole();
        $this->assertCount(22, array_filter(array_column($course->lessons, 'practice_scenario')));
        $this->assertNull($course->category);
        $this->assertNull($course->access_tier);
        $this->assertFalse($course->is_published);
        $this->patch('/pmwayadmin/learning/courses/'.$course->id.'/publish')->assertSessionHasErrors('course');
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
        $this->assertCount(22, array_filter(array_column($course->fresh()->lessons, 'practice_scenario')));
    }

    public function test_course_deletion_is_admin_only_confirmed_and_preserves_enrollment_and_audit(): void
    {
        $this->withoutVite();
        $admin = User::factory()->create(['is_admin' => true, 'onboarding_step' => 3, 'email_verified_at' => now()]);
        $member = User::factory()->create(['is_admin' => false, 'onboarding_step' => 3, 'email_verified_at' => now()]);
        $course = LearningCourse::query()->where('slug', 'agile-scrum-fundamentals')->sole();
        DB::table('learning_demo_course_enrollments')->insert(['user_id' => $member->id, 'course_slug' => $course->slug, 'created_at' => now(), 'updated_at' => now()]);
        $url = '/pmwayadmin/learning/courses/'.$course->id;
        $this->actingAs($member)->deleteJson($url, ['confirmation' => 'DELETE'])->assertForbidden();
        $this->actingAs($admin)->deleteJson($url, ['confirmation' => 'DELETE NOW'])->assertUnprocessable();
        // An enrolled course cannot be deleted, only archived: new visitors lose it, enrolled learners keep it.
        $this->deleteJson($url, ['confirmation' => 'DELETE'])->assertUnprocessable();
        $this->patch($url.'/archive')->assertSessionHasNoErrors();
        $this->assertDatabaseHas('activity_audit_events', ['event' => 'course_archived', 'subject_id' => $course->id]);
        $this->actingAs($member)->get('/learning/courses/'.$course->slug)->assertOk();
        auth()->logout();
        $this->get('/learning/courses/'.$course->slug)->assertNotFound();
        $other = User::factory()->create(['is_admin' => false, 'onboarding_step' => 3, 'email_verified_at' => now()]);
        $this->actingAs($other)->post('/learning/courses/'.$course->slug.'/enroll')->assertNotFound();
        $this->actingAs($admin)->patch($url.'/archive')->assertSessionHasNoErrors();
        $this->assertNull($course->fresh()->archived_at);
        DB::table('learning_demo_course_enrollments')->where('course_slug', $course->slug)->delete();
        $this->deleteJson($url, ['confirmation' => ' dElEtE '])->assertOk()->assertJsonPath('deleted', true);
        $this->assertSoftDeleted('learning_courses', ['id' => $course->id]);
        $this->assertDatabaseHas('learning_courses', ['id' => $course->id, 'is_published' => false]);
        $this->assertDatabaseHas('activity_audit_events', ['actor_id' => $admin->id, 'event' => 'course_deleted', 'subject_id' => $course->id]);
        $this->deleteJson($url, ['confirmation' => 'DELETE'])->assertNotFound();
        $this->actingAs($member)->get('/learning/courses/'.$course->slug)->assertNotFound();
    }

    public function test_deleted_workbook_course_can_be_reimported_without_inheriting_learner_records(): void
    {
        $this->withoutVite();
        $admin = User::factory()->create(['is_admin' => true, 'onboarding_step' => 3, 'email_verified_at' => now()]);
        $member = User::factory()->create(['is_admin' => false, 'onboarding_step' => 3, 'email_verified_at' => now()]);
        $this->actingAs($admin);
        $root = '/pmwayadmin/learning/courses/import';
        $base = 'scrum-foundations-the-2020-scrum-guide';
        $workbook = fn () => UploadedFile::fake()->createWithContent('course.xlsx', file_get_contents(resource_path('templates/scrum-course-sample.xlsx')));
        $validate = fn () => $this->postJson($root.'/validate', ['file' => $workbook()]);
        $create = function () use ($validate, $root): void {
            $token = $validate()->assertOk()->json('token');
            $this->postJson($root.'/drafts', ['token' => $token])->assertOk();
        };
        $create();
        $original = LearningCourse::query()->where('slug', $base)->sole();
        $validate()->assertUnprocessable()->assertJsonValidationErrors('file');
        foreach (['learning_demo_course_enrollments', 'learning_demo_course_saves'] as $table) {
            DB::table($table)->insert(['user_id' => $member->id, 'course_slug' => $base, 'created_at' => now(), 'updated_at' => now()]);
        }
        $original->delete(); // Removed before enrolled courses became archive-only.
        $create();
        $replacement = LearningCourse::query()->where('slug', $base.'--reimport-2')->sole();
        $this->assertNotSame($original->id, $replacement->id);
        $this->assertSame($original->title, $replacement->title);
        $this->assertFalse($replacement->is_published);
        $this->assertSoftDeleted('learning_courses', ['id' => $original->id]);
        foreach (['learning_demo_course_enrollments', 'learning_demo_course_saves'] as $table) {
            $this->assertDatabaseHas($table, ['user_id' => $member->id, 'course_slug' => $base]);
            $this->assertDatabaseMissing($table, ['user_id' => $member->id, 'course_slug' => $replacement->slug]);
        }
        $validate()->assertUnprocessable()->assertJsonValidationErrors('file');
        $this->deleteJson('/pmwayadmin/learning/courses/'.$replacement->id, ['confirmation' => 'DELETE'])->assertOk();
        $create();
        $this->assertDatabaseHas('learning_courses', ['slug' => $base.'--reimport-3', 'deleted_at' => null]);
    }

    public function test_manual_course_creation_uses_the_same_archived_link_policy(): void
    {
        $admin = User::factory()->create(['is_admin' => true, 'onboarding_step' => 3, 'email_verified_at' => now()]);
        $this->actingAs($admin);
        $course = LearningCourse::query()->where('slug', 'agile-scrum-fundamentals')->sole();
        $payload = [
            'title' => $course->title, 'summary' => 'New course summary.', 'overview' => 'New course overview.',
            'category' => 'Agile & Scrum', 'level' => 'Beginner', 'minutes' => 30, 'access_tier' => 'free',
            'is_published' => false, 'sort_order' => 0, 'objectives' => ['Learn planning'],
            'outline' => [['title' => 'Delivery', 'topics' => ['Planning']]],
            'lessons' => [['title' => 'Plan a delivery', 'body' => 'Study material', 'section_title' => 'Delivery', 'topic_title' => 'Planning']],
        ];
        $url = '/pmwayadmin/learning/courses';
        $this->post($url, ['course_payload' => json_encode($payload)])->assertSessionHasErrors('title');
        $this->deleteJson($url.'/'.$course->id, ['confirmation' => 'DELETE'])->assertOk();
        $this->post($url, ['course_payload' => json_encode($payload)])->assertSessionHasNoErrors()->assertRedirect();
        $this->assertDatabaseHas('learning_courses', ['slug' => $course->slug.'--reimport-2', 'deleted_at' => null]);
        $this->post($url, ['course_payload' => json_encode($payload)])->assertSessionHasErrors('title');
    }

}
