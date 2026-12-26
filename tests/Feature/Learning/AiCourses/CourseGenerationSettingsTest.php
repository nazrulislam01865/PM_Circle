<?php

namespace Tests\Feature\Learning\AiCourses;

use App\Domain\AI\Support\AiFailure;
use App\Domain\Learning\AiCourses\CourseAi;
use App\Models\AiCourseSettings;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Inertia\Testing\AssertableInertia as Assert;
use Tests\TestCase;

/** Courses → AI settings controls AI course generation (both course features) with the AI Setup provider. */
final class CourseGenerationSettingsTest extends TestCase
{
    use AiCourseTestSupport;
    use RefreshDatabase;

    private const PAGE = '/pmwayadmin/ai/course-assistant-settings';

    private const SAVE = '/pmwayadmin/ai/course-assistant-settings/course-generation';

    private const TEST = '/pmwayadmin/ai/course-assistant-settings/course-generation/test';

    protected function setUp(): void
    {
        parent::setUp();
        $this->setUpAiCourses(false);
        // Allowlisted but unpriced: it must not be offered.
        config(['pm-ai.allowed_models' => ['gpt-5-nano', 'gpt-5-mini']]);
        DB::table('ai_features')->whereIn('code', ['course_outline', 'course_lesson_draft'])->update(['model' => '']);
    }

    /** @return array<string, mixed> */
    private function body(array $changes = []): array
    {
        return array_replace(['enabled' => true, 'model' => 'gpt-5-nano', 'max_lessons' => 12, 'max_tokens' => 30000, 'retries' => 2], $changes);
    }

    public function test_settings_page_lists_the_course_generation_configuration(): void
    {
        $this->actingAs($this->admin())->get(self::PAGE)->assertOk()->assertInertia(fn (Assert $page) => $page
            ->component('admin/CourseAssistantSettings')
            ->where('courseGeneration.enabled', false)->where('courseGeneration.model', '')
            ->where('courseGeneration.models', [['value' => 'gpt-5-nano', 'label' => 'gpt-5-nano']])
            ->where('courseGeneration.gatewayEnabled', true)->where('courseGeneration.providerConfigured', true)
            ->where('courseGeneration.connection.status', 'Paused')->where('courseGeneration.connection.message', 'Choose a model for course generation.')
            ->where('courseGeneration.connection.testedAt', null)
            ->where('courseGeneration.maxLessons', 20)->where('courseGeneration.maxTokens', 24000)->where('courseGeneration.retries', 1)
            ->where('courseGeneration.timeoutSeconds', 50)->where('courseGeneration.aiSetupHref', '/admin/ai/workspace/providers'));
    }

    public function test_enabling_without_a_model_or_with_an_unlisted_model_is_rejected(): void
    {
        $this->actingAs($this->admin());
        $this->put(self::SAVE, $this->body(['model' => '']))->assertSessionHasErrors(['model' => 'Choose a model before switching course generation on.']);
        $this->put(self::SAVE, $this->body(['model' => 'gpt-5-mini']))->assertSessionHasErrors('model');
        $this->put(self::SAVE, $this->body(['max_lessons' => 30]))->assertSessionHasErrors('max_lessons');
        $this->assertSame(0, DB::table('ai_features')->whereIn('code', ['course_outline', 'course_lesson_draft'])->where('enabled', true)->count());
        $this->assertSame(0, DB::table('ai_audit_events')->where('subject_type', 'ai_features')->count());
    }

    public function test_saving_keeps_both_features_in_step_and_drives_the_workspace_connection(): void
    {
        $admin = $this->admin();
        $draft = $this->createDraft($admin);
        $this->get("/pmwayadmin/learning/ai-courses/{$draft->id}/2")->assertInertia(fn (Assert $page) => $page
            ->where('connection.status', 'Paused')->where('connection.setupHref', '/admin/ai/course-assistant-settings#course-generation'));
        $this->assertSame('FEATURE_DISABLED', CourseAi::paused('course_outline'));

        $this->put(self::SAVE, $this->body())->assertSessionHasNoErrors()->assertSessionHas('status', 'Course generation settings saved. Generation is on.');
        $rows = DB::table('ai_features')->whereIn('code', ['course_outline', 'course_lesson_draft'])->get(['enabled', 'model']);
        $this->assertSame([[1, 'gpt-5-nano'], [1, 'gpt-5-nano']], $rows->map(fn ($row) => [(int) $row->enabled, $row->model])->all());
        $settings = AiCourseSettings::current();
        $this->assertSame([12, 30000, 2, $admin->id], [$settings->max_lessons, $settings->max_tokens, $settings->retries, $settings->updated_by]);
        $this->assertSame(2, DB::table('ai_audit_events')->where('action', 'course_generation.enable')->count());
        $this->assertNull(CourseAi::paused('course_outline'));
        $this->assertNull(CourseAi::paused('course_lesson_draft'));
        $this->get("/pmwayadmin/learning/ai-courses/{$draft->id}/2")->assertInertia(fn (Assert $page) => $page->where('connection.status', 'Not tested'));

        // AI Setup edits the same rows: switching one feature off there pauses generation here too.
        DB::table('ai_features')->where('code', 'course_lesson_draft')->update(['enabled' => false]);
        $this->get(self::PAGE)->assertInertia(fn (Assert $page) => $page->where('courseGeneration.enabled', false)->where('courseGeneration.connection.status', 'Not tested'));

        $this->put(self::SAVE, $this->body(['enabled' => false]))->assertSessionHas('status', 'Course generation settings saved. Generation is off.');
        $this->assertSame(0, DB::table('ai_features')->whereIn('code', ['course_outline', 'course_lesson_draft'])->where('enabled', true)->count());
        $this->assertSame('gpt-5-nano', DB::table('ai_features')->where('code', 'course_outline')->value('model'));
    }

    public function test_the_connection_test_is_one_metered_call_through_course_ai(): void
    {
        $this->actingAs($this->admin());
        $this->post(self::TEST)->assertSessionHasErrors(['course_generation' => 'Choose a model for course generation.']);
        $this->assertSame(0, DB::table('ai_requests')->count());

        // The connection can be tested before generation is switched on.
        $this->put(self::SAVE, $this->body(['enabled' => false]))->assertSessionHasNoErrors();
        $this->provider->queue = [$this->outline(1)];
        $this->post(self::TEST)->assertSessionHasNoErrors()->assertSessionHas('status', 'Connection test passed (450 tokens used).');
        $this->assertCount(1, $this->provider->calls);
        $this->assertSame('course_outline', $this->provider->calls[0][0]);
        $this->assertSame(1, $this->provider->calls[0][1]['requested_lessons']);
        $this->assertSame('Connection test course', $this->provider->calls[0][1]['course']['title']);
        $request = DB::table('ai_requests')->sole();
        $this->assertSame(['course_outline', CourseAi::TEST_SUBJECT, null, 'completed', 'gpt-5-nano', 400, 50], [$request->feature_code, $request->subject_type, $request->subject_id, $request->status, $request->model, (int) $request->input_tokens, (int) $request->output_tokens]);
        $this->assertGreaterThan(0, (float) $request->cost_usd);
        $this->assertTrue(DB::table('ai_audit_events')->where('action', 'course_generation.connection.test')->exists());
        $this->get(self::PAGE)->assertInertia(fn (Assert $page) => $page->where('courseGeneration.connection.status', 'Partially tested')
            ->where('courseGeneration.enabled', false));

        $this->put(self::SAVE, $this->body())->assertSessionHasNoErrors();
        $this->get(self::PAGE)->assertInertia(fn (Assert $page) => $page->where('courseGeneration.connection.status', 'Partially tested')
            ->where('courseGeneration.connection.testedAt', fn ($value) => is_string($value) && $value !== ''));

        $this->provider->queue = [new AiFailure('PROVIDER_AUTH_FAILED', 503)];
        $this->post(self::TEST)->assertSessionHasErrors('course_generation');
        $this->assertSame(['failed', 'PROVIDER_AUTH_FAILED'], [DB::table('ai_requests')->orderByDesc('id')->value('status'), DB::table('ai_requests')->orderByDesc('id')->value('error_code')]);
        $this->get(self::PAGE)->assertInertia(fn (Assert $page) => $page->where('courseGeneration.connection.status', 'Needs attention'));
    }

    public function test_one_test_per_stage_and_durable_status_for_the_exact_saved_connection(): void
    {
        $this->actingAs($this->admin());
        $this->put(self::SAVE, $this->body(['enabled' => false]))->assertSessionHasNoErrors();
        $this->postJson(self::TEST, ['stage' => 'lesson_ai_assistant'])->assertUnprocessable();
        $this->assertSame([], $this->provider->calls);
        $this->provider->queue = [$this->outline(1), new AiFailure('PROVIDER_PERMISSION_DENIED', 403), $this->lessonResult()];
        $this->post(self::TEST)->assertSessionHasNoErrors();
        $this->post(self::TEST, ['stage' => 'course_lesson_draft'])->assertSessionHasErrors('course_generation');
        $this->get(self::PAGE)->assertInertia(fn (Assert $page) => $page->where('courseGeneration.connection.status', 'Needs attention'));
        $this->post(self::TEST, ['stage' => 'course_lesson_draft'])->assertSessionHasNoErrors();
        $this->travel(1)->days();
        \Illuminate\Support\Facades\Cache::flush();
        $this->get(self::PAGE)->assertInertia(fn (Assert $page) => $page->where('courseGeneration.enabled', false)
            ->where('courseGeneration.connection.status', 'Ready')->where('courseGeneration.connection.testedAt', fn ($v) => $v !== null));
        $this->assertSame(['course_outline', 'course_lesson_draft', 'course_lesson_draft'], array_column($this->provider->calls, 0));
        $this->assertDatabaseCount('ai_course_drafts', 0);
        config(['pm-ai.api_key' => 'different-synthetic-key-in-the-same-slot']);
        app(\App\Domain\AI\Services\AiRuntimeSettings::class)->forget();
        $this->get(self::PAGE)->assertInertia(fn (Assert $page) => $page->where('courseGeneration.connection.status', 'Not tested')
            ->where('courseGeneration.connection.testedAt', null));
        $this->assertDatabaseCount('ai_requests', 3); // Reloads do not make paid calls.
    }

    public function test_a_missing_primary_never_sends_a_diagnostic_to_the_backup(): void
    {
        $this->actingAs($this->admin());
        $this->put(self::SAVE, $this->body())->assertSessionHasNoErrors();
        $provider = DB::table('ai_workspace_providers')->where('adapter', 'openai')->where('is_default', true)->value('id');
        $backup = DB::table('ai_workspace_credentials')->insertGetId([
            'name' => 'Backup fixture', 'slot' => 'api_key', 'provider_id' => $provider, 'enabled' => true,
            'secret_encrypted' => \Illuminate\Support\Facades\Crypt::encryptString('synthetic-backup-key'),
            'suffix' => '-key', 'created_at' => now(), 'updated_at' => now(),
        ]);
        foreach (['course_outline', 'course_lesson_draft'] as $feature) {
            DB::table('ai_workspace_feature_routes')->updateOrInsert(['feature_code' => $feature],
                ['strategy' => 'priority_failover', 'backup_credential_id' => $backup, 'backup_model' => 'gpt-5-nano', 'created_at' => now(), 'updated_at' => now()]);
        }
        config(['pm-ai.api_key' => null]);
        app(\App\Domain\AI\Services\AiRuntimeSettings::class)->forget();
        app(\App\Domain\AI\Services\AiFeatureRouting::class)->forget();
        $this->post(self::TEST)->assertSessionHasErrors('course_generation');
        $this->get(self::PAGE)->assertInertia(fn (Assert $page) => $page->where('courseGeneration.providerConfigured', false)
            ->where('courseGeneration.connection.status', 'Paused'));
        $this->assertSame([], $this->provider->calls);
        $this->assertDatabaseCount('ai_requests', 0);
    }

    public function test_overlapping_test_does_not_create_a_second_reservation_or_contact_the_provider(): void
    {
        $this->actingAs($this->admin());
        $this->put(self::SAVE, $this->body())->assertSessionHasNoErrors();
        $lock = \Illuminate\Support\Facades\Cache::lock('pm:course-authoring:diagnostic:course_outline', 300);
        $this->assertTrue($lock->get());
        try {
            $this->post(self::TEST)->assertSessionHasErrors('course_generation');
            $this->assertSame([], $this->provider->calls);
            $this->assertDatabaseCount('ai_requests', 0);
        } finally { $lock->release(); }
    }

    public function test_lesson_tutor_retains_exact_diagnostic_after_cache_expiry_but_not_after_rotation(): void
    {
        $code = 'lesson_ai_assistant';
        $url = '/pmwayadmin/ai/feature-connection/'.$code;
        $this->actingAs($this->admin());
        DB::table('ai_features')->where('code', $code)->update(['enabled' => true, 'model' => 'gpt-5-nano']);
        // The isolated transport worker is not needed for this readback test; seed its real completion.
        $this->postJson($url)->assertOk()->assertJsonPath('pending', true);
        $row = DB::table('ai_requests')->where('subject_type', 'feature_connection_test')->sole();
        DB::table('ai_requests')->where('id', $row->id)->update(['status' => 'completed', 'updated_at' => now(), 'completed_at' => now()]);
        $this->getJson($url.'/'.$row->request_uuid)->assertOk()->assertJsonPath('connected', true);
        $this->travel(1)->days();
        \Illuminate\Support\Facades\Cache::flush();
        $this->getJson('/pmwayadmin/ai/workspace/connection/'.$code)->assertOk()->assertJsonPath('connection.connected', true)
            ->assertJsonMissingPath('connection.request_id');
        DB::table('ai_requests')->where('id', $row->id)->update(['status' => 'failed', 'error_code' => 'PROVIDER_PERMISSION_DENIED']);
        $this->get(self::PAGE)->assertInertia(fn (Assert $page) => $page->where('connection.connected', false)
            ->where('connection.code', 'PROVIDER_PERMISSION_DENIED'));
        config(['pm-ai.api_key' => 'different-synthetic-key-in-the-same-slot']);
        app(\App\Domain\AI\Services\AiRuntimeSettings::class)->forget();
        $this->get(self::PAGE)->assertInertia(fn (Assert $page) => $page->where('connection.code', 'NOT_TESTED')->where('connection.connected', false));
        $this->assertDatabaseCount('ai_requests', 1);
    }

    public function test_staff_without_ai_feature_management_cannot_configure_course_generation(): void
    {
        $staff = $this->admin(['courses.view', 'courses.manage']);
        $this->actingAs($staff)->get(self::PAGE)->assertOk()->assertInertia(fn (Assert $page) => $page->where('courseGeneration', null));
        $this->put(self::SAVE, $this->body())->assertForbidden();
        $this->post(self::TEST)->assertForbidden();

        $noCourses = $this->admin(['ai_workspace.view', 'ai_workspace.manage']);
        $this->actingAs($noCourses)->put(self::SAVE, $this->body())->assertForbidden();
        $this->post(self::TEST)->assertForbidden();
        $this->assertSame(0, DB::table('ai_features')->whereIn('code', ['course_outline', 'course_lesson_draft'])->where('enabled', true)->count());
        $this->assertSame([], $this->provider->calls);

        $manager = $this->admin(['courses.view', 'courses.manage', 'ai_workspace.view', 'ai_workspace.manage']);
        $this->actingAs($manager)->put(self::SAVE, $this->body())->assertSessionHasNoErrors();
        $this->assertSame(2, DB::table('ai_features')->whereIn('code', ['course_outline', 'course_lesson_draft'])->where('enabled', true)->count());

        $member = $this->member();
        $this->actingAs($member)->put(self::SAVE, $this->body(['enabled' => false]))->assertForbidden();
    }
    public function test_generation_limit_form_cannot_overwrite_a_newer_central_model(): void
    {
        $this->actingAs($this->admin());
        $this->put(self::SAVE, $this->body(['enabled' => false]))->assertSessionHasNoErrors();
        $this->put(self::SAVE, $this->body(['expected_model' => 'gpt-5-nano', 'model' => 'gpt-5-mini', 'enabled' => false, 'max_lessons' => 11]))
            ->assertSessionHasNoErrors();
        $this->assertSame(11, AiCourseSettings::current()->max_lessons);
        $this->assertSame(2, DB::table('ai_features')->whereIn('code', ['course_outline', 'course_lesson_draft'])->where('model', 'gpt-5-nano')->count());
        $this->put(self::SAVE, $this->body(['expected_model' => '', 'enabled' => false, 'max_lessons' => 8]))->assertSessionHasErrors('model');
        $this->assertSame(11, AiCourseSettings::current()->max_lessons);
    }
    public function test_outline_success_cannot_hide_a_lesson_failure_for_the_same_route(): void
    {
        $this->actingAs($this->admin());
        $this->put(self::SAVE, $this->body())->assertSessionHasNoErrors();
        $this->provider->queue = [$this->outline(1)];
        $this->post(self::TEST)->assertSessionHasNoErrors();
        $receipt = (array) DB::table('ai_requests')->where('subject_type', CourseAi::TEST_SUBJECT)->first();
        unset($receipt['id']);
        $receipt['request_uuid'] = (string) \Illuminate\Support\Str::uuid();
        $receipt['feature_code'] = 'course_lesson_draft';
        $receipt['subject_type'] = 'ai_course_job';
        $receipt['status'] = 'failed';
        $receipt['error_code'] = 'PROVIDER_MODEL_NOT_FOUND';
        DB::table('ai_requests')->insert($receipt);
        $this->provider->queue = [$this->outline(1)];
        $this->post(self::TEST)->assertSessionHasNoErrors();
        $this->get(self::PAGE)->assertInertia(fn (Assert $page) => $page->where('courseGeneration.connection.status', 'Needs attention')
            ->where('courseGeneration.connection.message', fn ($v) => str_contains($v, 'Lesson drafting last request failed')));
    }
}
