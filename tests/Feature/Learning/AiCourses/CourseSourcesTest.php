<?php

namespace Tests\Feature\Learning\AiCourses;

use App\Domain\Learning\AiCourses\CourseGenerationService;
use App\Domain\Learning\AiCourses\Jobs\GenerateCourseOutline;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Queue;
use Inertia\Testing\AssertableInertia as Assert;
use Tests\TestCase;

final class CourseSourcesTest extends TestCase
{
    use AiCourseTestSupport, RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->setUpAiCourses();
        config(['pm-ai.course_source_search' => true]);
        Queue::fake();
    }

    private function searchAnswer(array $rows, array $returned): array
    {
        return ['status' => 'completed', 'usage' => ['input_tokens' => 9000, 'output_tokens' => 500], 'output' => [
            ['type' => 'web_search_call', 'status' => 'completed', 'action' => ['type' => 'search', 'sources' => array_map(fn (string $url): array => ['url' => $url], $returned)]],
            ['type' => 'message', 'content' => [['type' => 'output_text', 'text' => json_encode(['sources' => $rows])]]],
        ]];
    }

    private function row(string $url, string $title): array
    {
        return ['url' => $url, 'title' => $title, 'page_age' => '', 'description' => "What $title says."];
    }

    public function test_without_references_ai_finds_real_sources_writes_from_them_and_shows_them(): void
    {
        Http::fake(['*' => Http::response($this->searchAnswer(
            [$this->row('https://www.pmi.org/risk', 'Risk practice'), $this->row('https://invented.example.org/book', 'Invented'), $this->row('https://www.iso.org/risk', 'Risk guidelines')],
            ['https://www.pmi.org/risk', 'https://www.iso.org/risk'],
        ))]);
        $admin = $this->admin();
        $draft = $this->createDraft($admin);
        $service = app(CourseGenerationService::class);
        $job = $service->queue($draft, 'outline', $admin);

        $service->runOutline($job->id);
        // An address the search did not return is never shown.
        $this->assertSame(['Risk practice — https://www.pmi.org/risk', 'Risk guidelines — https://www.iso.org/risk'], $draft->refresh()->brief['references']);
        $this->assertSame([], $this->provider->calls);
        Queue::assertPushed(GenerateCourseOutline::class, fn (GenerateCourseOutline $next): bool => $next->sourced);

        $this->provider->queue = [$this->outline()];
        $service->runOutline($job->id, true);
        $this->assertSame('completed', $job->refresh()->status);
        $this->assertSame('What Risk practice says.', $this->provider->calls[0][1]['course']['source_findings'][0]['findings']);
        Http::assertSentCount(1);
        // The search is paid for by the course job: tokens plus one search.
        $request = DB::table('ai_requests')->where('subject_type', 'ai_course_job')->where('subject_id', $job->id)->orderBy('id')->first();
        $this->assertEqualsWithDelta(0.009 + 0.002 + (float) config('pm-ai.web_search_price_usd'), (float) $request->cost_usd, 0.0001);

        $this->get('/pmwayadmin/learning/ai-courses/'.$draft->id.'/2')->assertInertia(fn (Assert $page) => $page
            ->where('draft.sources.origin', 'ai')->where('draft.sources.items.0.url', 'https://www.pmi.org/risk')->has('draft.sources.items', 2)->etc());
    }

    public function test_a_failed_search_never_stops_the_course_and_own_references_are_not_searched(): void
    {
        Http::fake(['*' => Http::response(['error' => ['code' => 'invalid_request_error']], 400)]);
        $admin = $this->admin();
        $service = app(CourseGenerationService::class);
        $draft = $this->createDraft($admin);
        $job = $service->queue($draft, 'outline', $admin);
        $service->runOutline($job->id);
        $this->provider->queue = [$this->outline()];
        $service->runOutline($job->id, true);
        $this->assertSame(['completed', 'failed', []], [$job->refresh()->status, $draft->refresh()->brief['sources']['status'], $draft->brief['references']]);

        $own = $this->createDraft($admin, ['references' => 'My guide — https://example.com/guide']);
        $job = $service->queue($own, 'outline', $admin);
        $this->provider->queue = [$this->outline()];
        $service->runOutline($job->id);
        $this->assertSame('completed', $job->refresh()->status);
        Http::assertSentCount(1);
        $this->get('/pmwayadmin/learning/ai-courses/'.$own->id.'/2')->assertInertia(fn (Assert $page) => $page->where('draft.sources.origin', 'author')->where('draft.sources.items.0.title', 'My guide')->etc());
    }
}
