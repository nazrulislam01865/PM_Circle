<?php

namespace Tests\Feature\Admin;

use App\Domain\AI\Services\GenerationUsage;
use App\Models\LearningCourse;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Inertia\Testing\AssertableInertia as Assert;
use Tests\TestCase;

final class GenerationUsageTest extends TestCase
{
    use RefreshDatabase;

    private function request(string $status, array $values = []): int
    {
        return DB::table('ai_requests')->insertGetId($values + ['request_uuid' => (string) Str::uuid(), 'feature_code' => 'scenario_generate', 'subject_type' => 'course_image', 'subject_id' => 7,
            'status' => $status, 'model' => 'gpt-test', 'payload_encrypted' => 'x', 'created_at' => now(), 'updated_at' => now()]);
    }

    public function test_usage_adds_finished_requests_and_shows_the_most_an_open_one_can_cost(): void
    {
        $this->assertSame([], GenerationUsage::forSubjects(['course_image'], [7]));
        $this->request('completed', ['input_tokens' => 100, 'output_tokens' => 900, 'cost_usd' => 0.0123]);
        $this->request('failed');
        $this->request('completed', ['subject_type' => 'newsletter_image', 'input_tokens' => 5000, 'cost_usd' => 9]);
        $open = $this->request('running');
        foreach (['global', 'editorial'] as $scope) {
            $bucket = DB::table('ai_budget_usage')->insertGetId(['scope' => $scope, 'utc_day' => '2026-12-29', 'reserved_usd' => 0.05, 'spent_usd' => 0]);
            DB::table('ai_request_budget_allocations')->insert(['request_id' => $open, 'bucket_id' => $bucket, 'reserved_usd' => 0.05]);
        }

        $usage = GenerationUsage::forSubjects(['course_image'], [7])[7];
        $this->assertSame([100, 900, 0.0123, 0.05, false], [$usage['inputTokens'], $usage['outputTokens'], $usage['cost'], $usage['reserved'], $usage['unconfirmed']]);
        $this->assertNotNull($usage['startedAt']);

        DB::table('ai_requests')->where('id', $open)->update(['status' => 'completed', 'cost_usd' => 0.02]);
        $usage = GenerationUsage::forSubjects(['course_image'], [7])[7];
        $this->assertSame([0.0323, null, null], [$usage['cost'], $usage['reserved'], $usage['startedAt']]);
    }

    public function test_all_courses_reports_enrolled_people_and_the_server_refuses_to_delete_that_course(): void
    {
        $this->withoutVite();
        $admin = User::factory()->create(['is_admin' => true, 'status' => 'active', 'email_verified_at' => now()]);
        $course = LearningCourse::query()->orderBy('id')->first() ?? $this->fail('A library course is needed.');
        DB::table('learning_demo_course_enrollments')->where('course_slug', $course->slug)->delete();
        DB::table('learning_demo_course_enrollments')->insert(['user_id' => User::factory()->create()->id, 'course_slug' => $course->slug, 'created_at' => now(), 'updated_at' => now()]);

        $this->actingAs($admin)->get('/pmwayadmin/learning/ai-courses/all')->assertOk()->assertInertia(fn (Assert $page) => $page
            ->where('builtIn', fn ($rows) => collect($rows)->firstWhere('id', $course->id)['enrolledCount'] === 1)->etc());
        $this->deleteJson('/pmwayadmin/learning/courses/'.$course->id, ['confirmation' => 'DELETE'])->assertUnprocessable();
        $this->assertNotSoftDeleted($course);
    }
}
