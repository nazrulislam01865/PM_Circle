<?php

namespace Tests\Feature\Learning\AiCourses;

use App\Domain\AI\Support\AiFailure;
use App\Domain\Learning\AiCourses\AiCoursePresenter;
use App\Domain\Learning\AiCourses\Jobs\GenerateCourseOutline;
use App\Models\AiCourseJob;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Routing\Middleware\ThrottleRequests;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Queue;
use Tests\TestCase;

final class AiCourseRequestLimitTest extends TestCase
{
    use AiCourseTestSupport, RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->setUpAiCourses();
        // The shared authoring fixture normally disables this middleware.
        $this->withMiddleware(ThrottleRequests::class);
    }

    public function test_normal_editing_does_not_consume_the_generation_quota(): void
    {
        Queue::fake();
        $draft = $this->createDraft($this->admin());
        $url = "/pmwayadmin/learning/ai-courses/{$draft->id}";

        // An ordinary planning session used to reach the generation limit before even generating.
        for ($i = 0; $i < 12; $i++) {
            $this->put("$url/brief", $this->brief())->assertRedirect()->assertSessionHasNoErrors();
        }
        $this->post("$url/outline")->assertRedirect()->assertSessionHasNoErrors();
        $this->post("$url/outline")->assertSessionHasErrors(['draft' => 'A generation job is already running for this draft.']);
        Queue::assertPushed(GenerateCourseOutline::class, 1);
        $this->assertSame(1, AiCourseJob::query()->count());
        $this->assertSame([], $this->provider->calls);
    }

    public function test_outline_and_lessons_share_a_per_admin_ceiling_across_drafts_and_recover_after_a_minute(): void
    {
        Queue::fake();
        $admin = $this->admin();
        $a = $this->createDraft($admin);
        $b = $this->createDraft($admin);
        $aUrl = "/pmwayadmin/learning/ai-courses/{$a->id}";
        $bUrl = "/pmwayadmin/learning/ai-courses/{$b->id}";
        for ($i = 0; $i < 10; $i++) {
            $url = $i % 2 ? "$aUrl/outline" : "$bUrl/drafts";
            $this->postJson($url, ['retry' => 'invalid'])->assertUnprocessable();
        }

        $http = $this->postJson("$aUrl/outline");
        $http->assertTooManyRequests()->assertHeader('Retry-After');
        $this->assertGreaterThanOrEqual(1, (int) $http->headers->get('Retry-After'));
        $this->assertLessThanOrEqual(60, (int) $http->headers->get('Retry-After'));
        $this->post("$bUrl/drafts", [], ['X-Inertia' => 'true'])->assertStatus(303)
            ->assertRedirect(route('admin.ai-courses.workspace', ['draft' => $b->id, 'step' => 3]))
            ->assertHeader('Retry-After')->assertSessionHasErrors('draft');
        $this->assertStringContainsString('This request did not start a job.', session('errors')->first('draft'));
        $this->assertSame(0, AiCourseJob::query()->count());
        $this->actingAs($this->admin())->post("$aUrl/outline")->assertRedirect()->assertSessionHasNoErrors();
        $this->travel(61)->seconds();
        $this->actingAs($admin)->post("$bUrl/outline")->assertRedirect()->assertSessionHasNoErrors();
        Queue::assertPushed(GenerateCourseOutline::class, 2);
        $this->assertSame([], $this->provider->calls);
    }

    public function test_definitive_provider_throttle_stops_the_batch_instead_of_retrying_other_lessons(): void
    {
        $lessons = array_map(fn (int $i) => ['title' => "Lesson $i", 'module' => 'Core', 'outcome' => "Outcome $i", 'minutes' => 5], range(1, 3));
        $draft = $this->createDraft($this->admin(), ['mode' => 'manual', 'lessons' => $lessons]);
        $this->provider->queue = [new AiFailure('PROVIDER_RATE_LIMITED', 503, retrySafe: true, details: ['http_status' => 429])];

        $this->post("/pmwayadmin/learning/ai-courses/{$draft->id}/drafts")->assertRedirect();
        $job = AiCourseJob::query()->sole();
        $this->assertSame(['failed', 'PROVIDER_RATE_LIMITED'], [$job->status, $job->error_code]);
        $this->assertStringContainsString('Wait for the cooldown', AiCoursePresenter::jobReason($job));
        $this->assertCount(1, $this->provider->calls);
        $this->assertSame(1, DB::table('ai_requests')->where('subject_type', 'ai_course_job')->where('status', 'failed')->count());
        $this->assertSame(3, $draft->lessons()->whereNull('content')->count());
    }
}
