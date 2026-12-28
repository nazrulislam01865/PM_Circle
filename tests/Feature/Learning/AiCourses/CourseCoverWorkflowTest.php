<?php

namespace Tests\Feature\Learning\AiCourses;

use App\Domain\Learning\AiCourses\CourseBriefService;
use App\Domain\Learning\AiCourses\CourseCoverPrompt;
use App\Domain\Learning\AiCourses\CourseCoverAsset;
use App\Domain\Learning\AiCourses\CourseCoverWorkflow;
use App\Domain\Learning\AiCourses\Jobs\GenerateCourseCover;
use App\Models\AiCourseSettings;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Queue;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;
use Tests\TestCase;

final class CourseCoverWorkflowTest extends TestCase
{
    use AiCourseTestSupport, RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->setUpAiCourses();
        Queue::fake();
        Storage::fake('local');
    }

    public function test_auto_mode_is_opt_in_and_manual_outlines_dispatch_one_course_specific_cover(): void
    {
        $author = $this->admin();
        $brief = $this->brief(['mode' => 'manual', 'constraints' => 'Show the scanner, not a generic office. Contact learner@private.test or https://private.test/brief. <script>secret_note</script>', 'lessons' => [['title' => 'Audit delayed inbound shipments', 'module' => 'Receiving',
            'outcome' => 'Prioritise the dock with a coverage gap', 'minutes' => 9]]]);
        $before = app(CourseBriefService::class)->create($author, $brief);
        $this->assertFalse(CourseCoverWorkflow::required($before));
        Queue::assertNothingPushed();
        AiCourseSettings::current()->update(['cover_enabled' => true]);
        $plain = app(CourseBriefService::class)->create($author, $brief);
        CourseCoverWorkflow::automatic($plain);
        $this->assertFalse(CourseCoverWorkflow::required($plain->refresh()), 'Switched on for the site is not enough: the author asks for it.');
        Queue::assertNothingPushed();
        $draft = app(CourseBriefService::class)->create($author, [...$brief, 'cover_auto' => true, 'cover_prompt' => 'A forklift at dawn, warm colours']);
        $this->assertTrue(CourseCoverWorkflow::required($draft));
        $attempt = $draft->refresh()->cover_attempt;
        CourseCoverWorkflow::automatic($draft);
        app(CourseCoverWorkflow::class)->queue($draft, $author, true);
        Queue::assertPushed(GenerateCourseCover::class, 1);
        $this->assertSame($attempt, $draft->refresh()->cover_attempt);
        $this->assertSame('queued', CourseCoverWorkflow::state($draft));
        $this->assertSame('missing', CourseCoverWorkflow::state($before->fresh()));
        $prompt = CourseCoverPrompt::build(CourseCoverPrompt::facts($draft), 'Use ink illustrations', '1536x1024');
        foreach (['Risk Registers', 'fictional Dhaka warehouse', 'dock with a coverage gap', 'Audit delayed inbound shipments', 'Use ink illustrations', '1536x1024', 'Show the scanner', 'A forklift at dawn, warm colours'] as $part) {
            $this->assertStringContainsString($part, $prompt);
        }
        $this->assertStringNotContainsString('private.test', $prompt);
        $this->assertStringNotContainsString('secret_note', $prompt);
        Http::assertNothingSent();
    }

    public function test_pre_worker_edits_do_not_spend_and_obsolete_delivery_cannot_steal_the_current_attempt(): void
    {
        AiCourseSettings::current()->update(['cover_enabled' => true]);
        $draft = app(CourseBriefService::class)->create($author = $this->admin(), $this->brief());
        try {
            app(CourseCoverWorkflow::class)->queue($draft, $author);
            $this->fail('An empty plan must never consume an image request.');
        } catch (ValidationException $failure) {
            $this->assertArrayHasKey('cover', $failure->errors());
        }
        app(CourseBriefService::class)->addLesson($draft, ['title' => 'Trace a dependency', 'module' => 'Planning', 'outcome' => 'Locate critical path risks']);
        app(CourseCoverWorkflow::class)->queue($draft, $author);
        $attempt = $draft->refresh()->cover_attempt;
        $draft->update(['topic' => 'New course topic']);
        $this->app->call([new GenerateCourseCover($draft->id, $attempt), 'handle']);
        $this->assertSame('failed', $draft->refresh()->cover_status);
        $this->assertSame('COURSE_COVER_OUTDATED', $draft->cover_error_code);
        CourseCoverWorkflow::automatic($draft);
        Queue::assertPushed(GenerateCourseCover::class, 1);
        app(CourseCoverWorkflow::class)->queue($draft, $author);
        $this->assertNotSame($attempt, $draft->refresh()->cover_attempt);
        $this->app->call([new GenerateCourseCover($draft->id, $attempt), 'handle']);
        $this->assertSame('queued', $draft->refresh()->cover_status);
        Http::assertNothingSent();
    }

    public function test_ready_is_bound_to_course_facts_and_actual_draft_owned_file(): void
    {
        $draft = app(CourseBriefService::class)->create($this->admin(), $this->brief());
        $name = (string) Str::uuid().'.webp';
        $path = 'course-covers/drafts/'.$draft->id.'/'.$name;
        $draft->update(['cover_status' => 'ready', 'cover_source_hash' => CourseCoverWorkflow::fingerprint($draft), 'cover_image_path' => $path]);
        $this->assertSame('stale', CourseCoverWorkflow::state($draft));
        Storage::disk('local')->put($path, 'private test fixture');
        $this->assertSame('ready', CourseCoverWorkflow::state($draft));
        $this->assertFalse(CourseCoverWorkflow::ownsPath($draft, 'course-covers/drafts/'.($draft->id + 1).'/'.$name));
        $draft->update(['blurb' => 'A substantially different programme']);
        $this->assertSame('stale', CourseCoverWorkflow::state($draft));
    }

    public function test_regeneration_needs_the_revision_seen_by_the_requester(): void
    {
        $settings = AiCourseSettings::current();
        $draft = app(CourseBriefService::class)->create($author = $this->admin(), $this->brief());
        app(CourseBriefService::class)->addLesson($draft, ['title' => 'Plan scope', 'module' => 'Planning', 'outcome' => 'Set a boundary']);
        $settings->update(['cover_enabled' => true]);
        $attempt = (string) Str::uuid();
        $path = 'course-covers/drafts/'.$draft->id.'/'.$attempt.'.webp';
        Storage::disk('local')->put($path, 'private test fixture');
        $draft->update(['cover_status' => 'ready', 'cover_attempt' => $attempt, 'cover_image_path' => $path, 'cover_source_hash' => CourseCoverWorkflow::fingerprint($draft)]);
        $version = CourseCoverAsset::version($draft);
        $covers = app(CourseCoverWorkflow::class);
        foreach ([null, str_repeat('0', 64)] as $obsolete) {
            try {
                $covers->queue($draft, $author, true, $obsolete);
                $this->fail('Obsolete or missing confirmation must not spend.');
            } catch (ValidationException $failure) {
                $this->assertArrayHasKey('cover', $failure->errors());
            }
        }
        Queue::assertNothingPushed();
        $covers->queue($draft, $author, true, $version);
        $covers->queue($draft, $author, true, $version);
        Queue::assertPushed(GenerateCourseCover::class, 1);
        Http::assertNothingSent();
    }

    public function test_unknown_outcome_and_approved_drafts_accept_no_new_paid_attempt(): void
    {
        AiCourseSettings::current()->update(['cover_enabled' => true]);
        $draft = app(CourseBriefService::class)->create($author = $this->admin(), $this->brief());
        foreach ([['cover_status' => 'unknown'], ['cover_status' => 'missing', 'stage' => 'approved'], ['stage' => 'published']] as $changes) {
            $draft->update($changes);
            try {
                app(CourseCoverWorkflow::class)->queue($draft, $author, true);
                $this->fail('A protected cover must not admit a new attempt.');
            } catch (ValidationException $failure) {
                $this->assertArrayHasKey('cover', $failure->errors());
            }
        }
        Queue::assertNothingPushed();
        Http::assertNothingSent();
    }
}
