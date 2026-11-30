<?php

namespace Tests\Feature\Learning;

use App\Models\LearningCourse;
use App\Models\User;
use App\Services\Learning\CourseDraftReview;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Inertia\Testing\AssertableInertia as Assert;
use Tests\TestCase;

final class CourseBulkWorkflowTest extends TestCase
{
    use RefreshDatabase;

    public function test_validation_draft_review_and_explicit_publication(): void
    {
        $this->withoutVite();
        $admin = User::factory()->create(['is_admin' => true, 'onboarding_step' => 3, 'email_verified_at' => now()]);
        $member = User::factory()->create(['is_admin' => false, 'onboarding_step' => 3, 'email_verified_at' => now()]);
        $root = '/admin/learning/courses/import';
        $file = fn () => UploadedFile::fake()->createWithContent('courses.xlsx', file_get_contents(base_path('tests/Fixtures/learning/course-workbook.xlsx')));
        $this->actingAs($member)->postJson($root.'/validate', ['file' => $file()])->assertForbidden();
        $this->actingAs($admin);
        $validated = $this->postJson($root.'/validate', ['file' => $file()])->assertOk()->assertJsonPath('stats.lessons', 1)->json();
        $this->assertDatabaseMissing('learning_courses', ['slug' => 'workbook-integration-qa']);
        $url = $this->postJson($root.'/drafts', ['token' => $validated['token']])->assertOk()->json('url');
        $course = LearningCourse::query()->where('slug', 'workbook-integration-qa')->sole();
        $this->assertFalse($course->is_published);
        $this->postJson($root.'/drafts', ['token' => $validated['token']])->assertUnprocessable();
        $this->get($url)->assertInertia(fn (Assert $page) => $page->component('admin/LearningCourseEditor')->has('bulkReview.revision')->has('course.lessons.0.knowledge_checks', 1));
        $review = app(CourseDraftReview::class);
        $payload = $review->payload($course);
        $revision = $review->fingerprint($payload);
        $questionId = $course->questions()->sole()->id;
        $this->postJson($root.'/'.$course->id.'/finalize', ['revision' => $revision])->assertUnprocessable();
        $payload['lessons'][0]['knowledge_checks'][0]['explanation'] = 'Updated explanation';
        $payload['lessons'][0]['learning_outcome'] = '**Updated outcome**';
        $saved = $this->postJson($url, ['course_payload' => json_encode($payload), 'revision' => $revision, 'finalize' => true])->assertOk()->json();
        $this->assertFalse($course->fresh()->is_published);
        $this->assertSame('Updated explanation', $course->questions()->findOrFail($questionId)->explanation);
        $this->assertSame(1, $course->questions()->count());
        $this->postJson($url, ['course_payload' => json_encode($payload), 'revision' => $revision, 'finalize' => true])->assertUnprocessable();
        $this->get($saved['url'])->assertInertia(fn (Assert $page) => $page->component('admin/LearningCourseFinalize')->where('stats.questions', 1));
        $this->postJson($saved['url'], ['revision' => $saved['revision']])->assertOk();
        $this->assertTrue($course->fresh()->is_published);
    }
}
