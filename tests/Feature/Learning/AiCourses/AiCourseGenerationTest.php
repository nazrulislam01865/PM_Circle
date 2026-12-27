<?php

namespace Tests\Feature\Learning\AiCourses;

use App\Domain\AI\Contracts\AiProvider;
use App\Domain\AI\Providers\OpenAiResponsesProvider;
use App\Domain\AI\Services\AiGateway;
use App\Domain\AI\Support\AiFailure;
use App\Domain\Learning\AiCourses\CourseGenerationService;
use App\Domain\Learning\AiCourses\Jobs\DraftCourseLessons;
use App\Domain\Learning\AiCourses\Jobs\GenerateCourseOutline;
use App\Models\AiCourseJob;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\Client\ConnectionException;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Queue;
use Illuminate\Support\Str;
use Inertia\Testing\AssertableInertia as Assert;
use Tests\Support\AiResponsesFixture;
use Tests\TestCase;

final class AiCourseGenerationTest extends TestCase
{
    use AiCourseTestSupport;
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->setUpAiCourses();
    }

    public function test_estimates_follow_the_prototype_formulas_and_jobs_are_queued(): void
    {
        Queue::fake();
        $admin = $this->admin();
        $draft = $this->createDraft($admin);
        $this->post("/pmwayadmin/learning/ai-courses/{$draft->id}/outline")->assertSessionHasNoErrors();
        $job = AiCourseJob::query()->sole();
        $this->assertSame(['outline', 'queued', 1, 1720], [$job->step, $job->status, $job->attempts, $job->estimate_tokens]);
        Queue::assertPushed(GenerateCourseOutline::class, fn ($pushed) => $pushed->jobId === $job->id);
        $this->post("/pmwayadmin/learning/ai-courses/{$draft->id}/outline")->assertSessionHasErrors(['draft' => 'A generation job is already running for this draft.']);

        $manual = $this->createDraft($admin, ['mode' => 'manual', 'lessons' => array_map(fn ($i) => ['title' => "L$i", 'module' => '', 'outcome' => "O$i", 'minutes' => 5], range(1, 4))]);
        $this->post("/pmwayadmin/learning/ai-courses/{$manual->id}/outline")->assertSessionHasErrors(['draft']);
        $this->post("/pmwayadmin/learning/ai-courses/{$manual->id}/drafts")->assertSessionHasNoErrors();
        $drafts = AiCourseJob::query()->where('draft_id', $manual->id)->sole();
        $this->assertSame(['lessons', 3600], [$drafts->step, $drafts->estimate_tokens]);
        Queue::assertPushed(DraftCourseLessons::class);
        $this->assertSame([], $this->provider->calls);
    }

    public function test_an_incomplete_brief_is_rejected_before_any_job_is_created(): void
    {
        $admin = $this->admin();
        $draft = $this->createDraft($admin);
        $draft->forceFill(['audience' => ''])->save();
        $this->post("/pmwayadmin/learning/ai-courses/{$draft->id}/outline")->assertSessionHasErrors(['draft' => 'Save a complete course brief first.']);
        $this->assertSame(0, AiCourseJob::query()->count());
    }

    public function test_provider_paused_when_the_feature_is_off_has_no_model_or_ai_is_disabled(): void
    {
        $admin = $this->admin();
        $draft = $this->createDraft($admin);
        DB::table('ai_features')->where('code', 'course_outline')->update(['enabled' => false]);
        $this->post("/pmwayadmin/learning/ai-courses/{$draft->id}/outline")
            ->assertSessionHas('status', 'Job not started: Course generation is switched off. Choose a model and switch it on.');
        $job = AiCourseJob::query()->sole();
        $this->assertSame(['provider_paused', 1, 'FEATURE_DISABLED'], [$job->status, $job->attempts, $job->error_code]);
        $this->get("/pmwayadmin/learning/ai-courses/{$draft->id}/2")->assertInertia(fn (Assert $page) => $page
            ->where('draft.latestJob.label', 'AC-'.$job->id)->where('draft.latestJob.statusLabel', 'Provider paused')->where('draft.latestJob.canRetry', false)
            ->where('draft.latestJob.reason', 'Course generation is switched off. Choose a model and switch it on.')
            ->where('draft.latestJob.setupHref', '/admin/ai/course-assistant-settings#course-generation')
            ->where('draft.latestJob.name', 'Outline')->where('draft.latestJobIssue', true)->where('connection.status', 'Paused'));

        DB::table('ai_features')->where('code', 'course_outline')->update(['enabled' => true, 'model' => '']);
        $this->post("/pmwayadmin/learning/ai-courses/{$draft->id}/outline");
        $this->assertSame('MODEL_NOT_CONFIGURED', AiCourseJob::query()->latest('id')->first()->error_code);
        $this->get("/pmwayadmin/learning/ai-courses/{$draft->id}/2")->assertInertia(fn (Assert $page) => $page
            ->where('draft.latestJob.reason', 'Choose a model for course generation.'));

        DB::table('ai_features')->where('code', 'course_outline')->update(['model' => 'gpt-5-nano']);
        config(['pm-ai.enabled' => false]);
        $this->post("/pmwayadmin/learning/ai-courses/{$draft->id}/outline");
        $this->assertSame(['provider_paused', 'AI_DISABLED'], [AiCourseJob::query()->latest('id')->first()->status, AiCourseJob::query()->latest('id')->first()->error_code]);
        $this->assertSame([], $this->provider->calls);
    }

    public function test_jobs_over_the_lesson_or_token_limits_are_blocked(): void
    {
        $admin = $this->admin();
        $draft = $this->createDraft($admin, ['count' => 4]);
        $this->put('/pmwayadmin/learning/ai-courses/settings', ['max_lessons' => 3, 'max_tokens' => 24000, 'retries' => 1]);
        $this->post("/pmwayadmin/learning/ai-courses/{$draft->id}/outline")
            ->assertSessionHas('status', 'Job not started: The job is above the lesson or token limits in the course generation settings.');
        $this->assertSame('blocked_by_limits', AiCourseJob::query()->latest('id')->first()->status);
        $this->get("/pmwayadmin/learning/ai-courses/{$draft->id}/2")->assertInertia(fn (Assert $page) => $page->where('draft.latestJob.setupHref', null));

        $this->put('/pmwayadmin/learning/ai-courses/settings', ['max_lessons' => 20, 'max_tokens' => 1000, 'retries' => 1]);
        $manual = $this->createDraft($admin, ['mode' => 'manual', 'lessons' => array_map(fn ($i) => ['title' => "L$i", 'module' => '', 'outcome' => "O$i", 'minutes' => 5], range(1, 2))]);
        $this->post("/pmwayadmin/learning/ai-courses/{$manual->id}/drafts");
        $job = AiCourseJob::query()->latest('id')->first();
        $this->assertSame(['blocked_by_limits', 1800], [$job->status, $job->estimate_tokens]);
        $this->assertSame([], $this->provider->calls);
    }

    public function test_outline_job_creates_lessons_and_records_real_tokens(): void
    {
        $admin = $this->admin();
        $draft = $this->createDraft($admin);
        $this->provider->queue = [$this->outline(4)];
        $this->post("/pmwayadmin/learning/ai-courses/{$draft->id}/outline")->assertSessionHas('status', 'Generation finished. Existing edits were kept.');
        $job = AiCourseJob::query()->sole();
        $this->assertSame(['completed', 450, 1720], [$job->status, $job->actual_tokens, $job->estimate_tokens]);
        $request = DB::table('ai_requests')->where('id', $job->ai_request_id)->first();
        $this->assertSame(['course_outline', 'ai_course_job', $job->id, 'completed', 400, 50], [$request->feature_code, $request->subject_type, (int) $request->subject_id, $request->status, (int) $request->input_tokens, (int) $request->output_tokens]);
        $this->assertSame('course_outline', $this->provider->calls[0][0]);
        $this->assertSame(4, $this->provider->calls[0][1]['requested_lessons']);
        $this->assertSame('Risk Registers for New PMs', $this->provider->calls[0][1]['course']['title']);
        $draft->refresh();
        $this->assertSame('outline', $draft->stage);
        $this->assertSame(['Lesson 1: risk practice', 'Lesson 2: risk practice', 'Lesson 3: risk practice', 'Lesson 4: risk practice'], $draft->lessons()->pluck('title')->all());
        $this->assertSame(['ai'], $draft->lessons()->distinct()->pluck('seed')->all());
        $this->get("/pmwayadmin/learning/ai-courses/{$draft->id}/3")->assertInertia(fn (Assert $page) => $page
            ->where('draft.latestJob.actualTokens', 450)->where('draft.latestJob.status', 'completed')->where('draft.latestJobIssue', false)
            ->where('connection.status', 'Partially tested')
            ->where('connection.message', fn (string $message) => str_contains($message, 'Outline response verified; lesson generation has not yet been verified'))
            ->has('draft.lessons', 4));
    }

    public function test_lesson_drafting_fills_only_missing_seeded_lessons_and_never_overwrites_saved_edits(): void
    {
        Queue::fake();
        $admin = $this->admin();
        $draft = $this->createDraft($admin, ['mode' => 'manual', 'lessons' => array_map(fn ($i) => ['title' => "Planned $i", 'module' => '', 'outcome' => "Outcome $i", 'minutes' => 5], range(1, 3))]);
        $this->post("/pmwayadmin/learning/ai-courses/{$draft->id}/lessons")->assertSessionHas('status', 'Blank lesson added. Add its outcome and content.');
        [$first, $second, $third, $blank] = $draft->lessons()->get()->all();
        $this->assertSame('manual', $blank->seed);
        // All outline rows need a saved outcome before lesson drafting unlocks.
        $this->put("/pmwayadmin/learning/ai-courses/{$draft->id}/lessons/{$blank->id}", ['title' => 'Manual lesson', 'module' => 'Core', 'outcome' => 'Complete the manual exercise', 'minutes' => 5])->assertSessionHasNoErrors();
        $this->put("/pmwayadmin/learning/ai-courses/{$draft->id}/lessons/{$first->id}/content", $this->contentPayload(['a' => 'Admin edit']))->assertSessionHasNoErrors();
        $this->post("/pmwayadmin/learning/ai-courses/{$draft->id}/drafts")->assertSessionHasNoErrors();
        $job = AiCourseJob::query()->sole();
        $this->assertSame(1800, $job->estimate_tokens);
        // The admin saves lesson two while the job is waiting: the job must keep that edit.
        $this->put("/pmwayadmin/learning/ai-courses/{$draft->id}/lessons/{$second->id}/content", $this->contentPayload(['a' => 'Saved while queued']))->assertSessionHasNoErrors();
        $this->provider->queue = [$this->lessonResult('third')];
        (new DraftCourseLessons($job->id))->handle(app(CourseGenerationService::class));

        $job->refresh();
        $this->assertSame(['completed', 450], [$job->status, $job->actual_tokens]);
        $this->assertCount(1, $this->provider->calls);
        $this->assertSame('Planned 3', $this->provider->calls[0][1]['lesson']['title']);
        $this->assertSame('Admin edit', $first->refresh()->content['quiz']['options'][0]);
        $this->assertSame('Saved while queued', $second->refresh()->content['quiz']['options'][0]);
        $this->assertSame('Which entry is most useful? third', $third->refresh()->content['quiz']['q']);
        $this->assertNull($third->starter);
        $this->assertNull($blank->refresh()->content);
        $this->assertSame('lessons', $draft->refresh()->stage);
        $this->post("/pmwayadmin/learning/ai-courses/{$draft->id}/drafts")->assertSessionHasErrors(['draft' => 'There are no missing lesson drafts to generate.']);
    }

    public function test_a_single_lesson_can_be_drafted(): void
    {
        $admin = $this->admin();
        $draft = $this->createDraft($admin, ['mode' => 'manual', 'lessons' => array_map(fn ($i) => ['title' => "Planned $i", 'module' => '', 'outcome' => "Outcome $i", 'minutes' => 5], range(1, 2))]);
        $target = $draft->lessons()->get()[1];
        $this->provider->queue = [$this->lessonResult()];
        $this->post("/pmwayadmin/learning/ai-courses/{$draft->id}/drafts", ['lesson' => $target->id])->assertSessionHasNoErrors();
        $job = AiCourseJob::query()->sole();
        $this->assertSame([$target->id, 900, 'completed'], [$job->lesson_id, $job->estimate_tokens, $job->status]);
        $this->assertNotNull($target->refresh()->content);
        $this->assertNull($draft->lessons()->get()[0]->content);
        $this->post("/pmwayadmin/learning/ai-courses/{$draft->id}/drafts", ['lesson' => 999999])->assertNotFound();
    }

    public function test_a_timed_out_job_can_be_retried_once_as_the_same_job(): void
    {
        $admin = $this->admin();
        $draft = $this->createDraft($admin);
        $this->provider->queue = [new ConnectionException('timeout'), $this->outline(4)];
        $this->post("/pmwayadmin/learning/ai-courses/{$draft->id}/outline")->assertSessionHas('status', 'The job timed out. You can retry the same job.');
        $job = AiCourseJob::query()->sole();
        $this->assertSame(['timed_out', 1, 0], [$job->status, $job->attempts, $job->actual_tokens]);
        $this->assertSame('provider_status_unknown', DB::table('ai_requests')->where('id', $job->ai_request_id)->value('status'));
        $this->assertSame(0, $draft->lessons()->count());
        $this->get("/pmwayadmin/learning/ai-courses/{$draft->id}/2")->assertInertia(fn (Assert $page) => $page->where('draft.latestJob.canRetry', true)->where('draft.latestJob.statusLabel', 'Timed out'));

        $this->post("/pmwayadmin/learning/ai-courses/{$draft->id}/outline", ['retry' => true])->assertSessionHasNoErrors();
        $this->assertSame(1, AiCourseJob::query()->count());
        $job->refresh();
        $this->assertSame(['completed', 2, 450], [$job->status, $job->attempts, $job->actual_tokens]);
        $this->assertSame(4, $draft->lessons()->count());
        $this->post("/pmwayadmin/learning/ai-courses/{$draft->id}/outline", ['retry' => true])->assertSessionHasErrors(['draft']);
    }

    public function test_retry_limit_is_enforced_and_other_failures_are_not_retryable(): void
    {
        $admin = $this->admin();
        $this->actingAs($admin)->put('/pmwayadmin/learning/ai-courses/settings', ['max_lessons' => 20, 'max_tokens' => 24000, 'retries' => 0]);
        $draft = $this->createDraft($admin);
        $this->provider->queue = [new AiFailure('PROVIDER_STATUS_UNKNOWN', 503, details: ['cause' => 'CONNECTION_TIMEOUT_OR_TRANSPORT'])];
        $this->post("/pmwayadmin/learning/ai-courses/{$draft->id}/outline");
        $job = AiCourseJob::query()->sole();
        $this->assertSame('timed_out', $job->status);
        $this->get("/pmwayadmin/learning/ai-courses/{$draft->id}/2")->assertInertia(fn (Assert $page) => $page->where('draft.latestJob.canRetry', false));
        $this->post("/pmwayadmin/learning/ai-courses/{$draft->id}/outline", ['retry' => true])->assertSessionHasErrors(['draft']);

        $other = $this->createDraft($admin);
        $this->provider->queue = [['lessons' => []]];
        $this->post("/pmwayadmin/learning/ai-courses/{$other->id}/outline")->assertSessionHas('status', 'The job failed. Check the job status and AI Setup.');
        $failed = AiCourseJob::query()->where('draft_id', $other->id)->sole();
        $this->assertSame(['failed', 'INVALID_AI_RESPONSE', 450], [$failed->status, $failed->error_code, $failed->actual_tokens]);
        $this->assertSame(0, $other->lessons()->count());
    }

    public function test_members_cannot_request_the_course_authoring_features(): void
    {
        $member = $this->member();
        foreach (['course_outline', 'course_lesson_draft'] as $feature) {
            $this->actingAs($member)->postJson('/ai/requests', ['client_request_key' => (string) Str::uuid(), 'feature' => $feature, 'accepted_max_credits' => 0])
                ->assertUnprocessable()->assertJsonValidationErrors('feature');
        }
        $this->expectException(AiFailure::class);
        app(AiGateway::class)->submit($member, ['client_request_key' => (string) Str::uuid(), 'feature' => 'course_outline']);
    }

    public function test_each_lesson_is_drafted_in_its_own_queue_run_and_totals_stay_on_one_job(): void
    {
        Queue::fake();
        $admin = $this->admin();
        $draft = $this->createDraft($admin, ['mode' => 'manual', 'lessons' => array_map(fn ($i) => ['title' => "Planned $i", 'module' => '', 'outcome' => "Outcome $i", 'minutes' => 5], range(1, 3))]);
        $this->post("/pmwayadmin/learning/ai-courses/{$draft->id}/drafts")->assertSessionHasNoErrors();
        $job = AiCourseJob::query()->sole();
        $this->assertSame(2700, $job->estimate_tokens);
        $this->provider->queue = [$this->lessonResult('one'), $this->lessonResult('two'), $this->lessonResult('three'), $this->outline(3)];
        $service = app(CourseGenerationService::class);

        // First run: one provider call, the job stays running and the next run is queued.
        (new DraftCourseLessons($job->id))->handle($service);
        $this->assertCount(1, $this->provider->calls);
        $this->assertSame(['running', 450], [$job->refresh()->status, $job->actual_tokens]);
        Queue::assertPushed(DraftCourseLessons::class, fn ($pushed) => $pushed->jobId === $job->id && $pushed->continuation);
        $this->assertSame('lessons', $draft->refresh()->stage);

        (new DraftCourseLessons($job->id, true))->handle($service);
        $this->get("/pmwayadmin/learning/ai-courses/{$draft->id}/3")->assertInertia(fn (Assert $page) => $page
            ->where('draft.latestJob.progress.done', 2)->where('draft.latestJob.progress.total', 3)->where('draft.latestJob.progress.current', 'Planned 2'));
        (new DraftCourseLessons($job->id, true))->handle($service);
        // The lessons are written; the last run completes the course page (a manual plan had no outline call).
        $this->assertSame('running', $job->refresh()->status);
        (new DraftCourseLessons($job->id, true))->handle($service);
        $job->refresh();
        $this->assertSame(['course_lesson_draft', 'course_lesson_draft', 'course_lesson_draft', 'course_outline'], array_column($this->provider->calls, 0));
        $this->assertSame('Planned 1', $this->provider->calls[3][1]['approved_lessons'][0]['title']);
        $this->assertSame(['completed', 1, 1800], [$job->status, $job->attempts, $job->actual_tokens]);
        $this->assertSame(3, $draft->lessons()->count(), 'The lesson plan itself is never changed by this call.');
        $this->get("/pmwayadmin/learning/ai-courses/{$draft->id}/3")->assertInertia(fn (Assert $page) => $page
            ->where('draft.details.missing', [])->where('draft.brief.tags', ['Risk management', 'Planning'])->has('draft.details.faq', 2));
        $this->assertSame(0, $draft->lessons()->whereNull('content')->count());

        // A stray continuation for a finished job never calls the provider again.
        (new DraftCourseLessons($job->id, true))->handle($service);
        $this->assertCount(4, $this->provider->calls);
    }

    public function test_a_lesson_in_the_wrong_format_is_asked_for_once_more_and_then_skipped_so_the_rest_continue(): void
    {
        Queue::fake();
        $admin = $this->admin();
        $draft = $this->createDraft($admin, ['mode' => 'manual', 'lessons' => array_map(fn ($i) => ['title' => "Planned $i", 'module' => '', 'outcome' => "Outcome $i", 'minutes' => 5], range(1, 3))]);
        $this->post("/pmwayadmin/learning/ai-courses/{$draft->id}/drafts")->assertSessionHasNoErrors();
        $job = AiCourseJob::query()->sole();
        $this->provider->queue = [$this->lessonResult('one'), new AiFailure('INVALID_AI_RESPONSE', 503), new AiFailure('INVALID_AI_RESPONSE', 503), $this->lessonResult('three')];
        $service = app(CourseGenerationService::class);
        [$first, $second, $third] = $draft->lessons()->get()->all();

        (new DraftCourseLessons($job->id))->handle($service);
        $this->assertSame($first->id, $job->refresh()->current_lesson_id);
        // Lesson 2 answers in the wrong format: the same lesson is asked for once more.
        (new DraftCourseLessons($job->id, true))->handle($service);
        Queue::assertPushed(DraftCourseLessons::class, fn ($pushed) => $pushed->retry === 1 && $pushed->skipped === []);
        $this->assertSame('running', $job->refresh()->status);
        // Still wrong: lesson 2 is skipped and lesson 3 is drafted in the next run.
        (new DraftCourseLessons($job->id, true, 1))->handle($service);
        Queue::assertPushed(DraftCourseLessons::class, fn ($pushed) => $pushed->retry === 0 && $pushed->skipped === [$second->id]
            && $pushed->outcome === ['status' => 'failed', 'code' => 'INVALID_AI_RESPONSE']);
        $this->assertSame($second->id, $job->refresh()->current_lesson_id);
        (new DraftCourseLessons($job->id, true, 0, [$second->id], ['status' => 'failed', 'code' => 'INVALID_AI_RESPONSE']))->handle($service);

        $this->assertCount(4, $this->provider->calls);
        $this->assertSame(['failed', 'INVALID_AI_RESPONSE', null], [$job->refresh()->status, $job->error_code, $job->current_lesson_id]);
        $this->assertNotNull($first->refresh()->content);
        $this->assertNull($second->refresh()->content);
        $this->assertNotNull($third->refresh()->content);
        $this->assertSame('lessons', $draft->refresh()->stage);
        // The skipped lesson can be drafted on its own afterwards.
        $this->get("/pmwayadmin/learning/ai-courses/{$draft->id}/3")->assertInertia(fn (Assert $page) => $page->where('draft.lessons.1.content', null)->where('draft.latestJob.status', 'failed'));
    }

    public function test_a_wrong_format_answer_followed_by_a_good_one_completes_the_lesson(): void
    {
        $admin = $this->admin();
        $draft = $this->createDraft($admin, ['mode' => 'manual', 'lessons' => [['title' => 'Planned', 'module' => '', 'outcome' => 'Outcome', 'minutes' => 5]]]);
        $this->provider->queue = [new AiFailure('INVALID_AI_RESPONSE', 503), $this->lessonResult('ok')];
        $this->post("/pmwayadmin/learning/ai-courses/{$draft->id}/drafts")->assertSessionHasNoErrors();
        $job = AiCourseJob::query()->sole();
        $this->assertSame(['completed', null], [$job->status, $job->current_lesson_id]);
        $this->assertNotNull($draft->lessons()->first()->content);
    }

    public function test_a_paused_provider_stops_the_whole_lesson_job(): void
    {
        Queue::fake();
        $admin = $this->admin();
        $draft = $this->createDraft($admin, ['mode' => 'manual', 'lessons' => array_map(fn ($i) => ['title' => "Planned $i", 'module' => '', 'outcome' => "Outcome $i", 'minutes' => 5], range(1, 2))]);
        $this->post("/pmwayadmin/learning/ai-courses/{$draft->id}/drafts")->assertSessionHasNoErrors();
        $job = AiCourseJob::query()->sole();
        $this->provider->queue = [new AiFailure('PROVIDER_NOT_CONFIGURED', 503)];
        (new DraftCourseLessons($job->id))->handle(app(CourseGenerationService::class));
        $this->assertSame(['provider_paused', 'PROVIDER_NOT_CONFIGURED'], [$job->refresh()->status, $job->error_code]);
        $this->assertCount(1, $this->provider->calls);
        Queue::assertNotPushed(DraftCourseLessons::class, fn ($pushed) => $pushed->continuation);
    }

    public function test_a_stalled_job_times_out_on_the_next_page_load_and_can_be_retried(): void
    {
        Queue::fake();
        $admin = $this->admin();
        $draft = $this->createDraft($admin, ['mode' => 'manual', 'lessons' => [['title' => 'Planned', 'module' => '', 'outcome' => 'Outcome', 'minutes' => 5]]]);
        $this->post("/pmwayadmin/learning/ai-courses/{$draft->id}/drafts")->assertSessionHasNoErrors();
        $job = AiCourseJob::query()->sole();
        $this->get("/pmwayadmin/learning/ai-courses/{$draft->id}/3")->assertInertia(fn (Assert $page) => $page->where('draft.latestJob.status', 'queued'));

        $this->travel(CourseGenerationService::STALE_MINUTES + 1)->minutes();
        $this->get("/pmwayadmin/learning/ai-courses/{$draft->id}/3")->assertInertia(fn (Assert $page) => $page
            ->where('draft.latestJob.status', 'timed_out')->where('draft.latestJob.canRetry', true));
        $this->assertSame('JOB_STALLED', $job->refresh()->error_code);
        // A late worker run does nothing.
        (new DraftCourseLessons($job->id))->handle(app(CourseGenerationService::class));
        $this->assertSame([], $this->provider->calls);
        $this->post("/pmwayadmin/learning/ai-courses/{$draft->id}/drafts", ['retry' => true])->assertSessionHasNoErrors();
        $this->assertSame(['queued', 2], [$job->refresh()->status, $job->attempts]);
    }

    public function test_real_responses_transport_drafts_a_course_with_the_course_timeout(): void
    {
        config(['pm-ai.course_authoring_timeout_seconds' => 48]);
        $this->app->instance(AiProvider::class, app(OpenAiResponsesProvider::class));
        $requests = [];
        Http::fake(function ($http, array $options) use (&$requests) {
            $properties = $http['text']['format']['schema']['properties'] ?? [];
            $kind = isset($properties['quiz']) ? 'lesson' : (isset($properties['lessons']) ? 'outline' : 'other');
            $requests[] = ['data' => $http->data(), 'timeout' => $options['timeout'] ?? null, 'kind' => $kind];
            $result = match ($kind) {
                'lesson' => $this->lessonResult('live'),
                'outline' => $this->outline(2),
                default => ['allowed' => true],
            };

            return Http::response(AiResponsesFixture::completed($result));
        });
        $admin = $this->admin();
        $draft = $this->createDraft($admin, ['count' => 2]);
        $this->post("/pmwayadmin/learning/ai-courses/{$draft->id}/outline")->assertSessionHasNoErrors();
        $this->assertSame(2, $draft->lessons()->count());
        $this->post("/pmwayadmin/learning/ai-courses/{$draft->id}/drafts")->assertSessionHasNoErrors();

        $job = AiCourseJob::query()->where('step', 'lessons')->sole();
        $this->assertSame('completed', $job->status, (string) $job->error_code);
        $this->assertSame(0, $draft->lessons()->whereNull('content')->count());
        $generation = array_values(array_filter($requests, fn ($request) => $request['kind'] !== 'other'));
        $this->assertSame(['outline', 'lesson', 'lesson'], array_column($generation, 'kind'));
        foreach ($generation as $request) {
            $this->assertEquals(48, $request['timeout']);
            $this->assertTrue($request['data']['text']['format']['strict']);
            $this->assertFalse($request['data']['store']);
            $this->assertStringContainsString('Mandatory authoring boundary', $request['data']['instructions']);
            $this->assertStringNotContainsString($draft->blurb, $request['data']['instructions'], 'Brief text stays in the user input, never in instructions.');
        }
        $context = json_decode($generation[1]['data']['input'][0]['content'], true, 512, JSON_THROW_ON_ERROR);
        $this->assertSame($draft->blurb, $context['course']['description']);
        // Schema version 2: the strict lesson schema asks for knowledge checks, glossary, scenario and FAQ, and the
        // input lists the active question types with their answer formats.
        $format = $generation[1]['data']['text']['format'];
        $this->assertSame(['module', 'blocks', 'takeaways', 'prompt', 'cue', 'quiz', 'knowledge_checks', 'glossary', 'scenario', 'faq', 'reading_heading', 'example', 'when_to_apply', 'reference_numbers'], $format['schema']['required']);
        $item = $format['schema']['properties']['knowledge_checks']['items'];
        $this->assertSame(['kind', 'difficulty', 'question_type', 'prompt', 'scenario_text', 'options', 'correct_option', 'explanation', 'option_explanations', 'review_block'], $item['required']);
        $this->assertFalse($item['additionalProperties']);
        $this->assertSame(['string', 'null'], $item['properties']['options']['properties']['D']['type']);
        $this->assertSame(5000, $generation[1]['data']['max_output_tokens']);
        $this->assertSame(['single_choice', 'multiple_choice', 'true_false', 'fill_blank', 'numeric', 'open_ended'], array_column($context['knowledge_check_rules']['allowed_question_types'], 'question_type'));
        $this->assertStringContainsString('correct_option', $context['knowledge_check_rules']['allowed_question_types'][1]['answer_format']);
        $lesson = $draft->lessons()->first();
        $this->assertCount(5, $lesson->content['knowledge_checks']);
        $this->assertCount(2, $lesson->content['glossary']);
        // Real provider usage is metered and copied onto the job.
        $this->assertSame(2, DB::table('ai_requests')->where('feature_code', 'course_lesson_draft')->where('status', 'completed')->count());
        $this->assertSame(200, $job->actual_tokens);
    }
}
