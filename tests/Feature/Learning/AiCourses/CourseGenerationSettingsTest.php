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

    private const PAGE = '/admin/ai/course-assistant-settings';

    private const SAVE = '/admin/ai/course-assistant-settings/course-generation';

    private const TEST = '/admin/ai/course-assistant-settings/course-generation/test';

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
        $this->get("/admin/learning/ai-courses/{$draft->id}/2")->assertInertia(fn (Assert $page) => $page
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
        $this->get("/admin/learning/ai-courses/{$draft->id}/2")->assertInertia(fn (Assert $page) => $page->where('connection.status', 'Not tested'));

        // AI Setup edits the same rows: switching one feature off there pauses generation here too.
        DB::table('ai_features')->where('code', 'course_lesson_draft')->update(['enabled' => false]);
        $this->get(self::PAGE)->assertInertia(fn (Assert $page) => $page->where('courseGeneration.connection.status', 'Paused'));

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
        $this->get(self::PAGE)->assertInertia(fn (Assert $page) => $page->where('courseGeneration.connection.status', 'Paused')
            ->where('courseGeneration.connection.message', 'Course generation is switched off. Choose a model and switch it on.'));

        $this->put(self::SAVE, $this->body())->assertSessionHasNoErrors();
        $this->get(self::PAGE)->assertInertia(fn (Assert $page) => $page->where('courseGeneration.connection.status', 'Ready')
            ->where('courseGeneration.connection.testedAt', fn ($value) => is_string($value) && $value !== ''));

        $this->provider->queue = [new AiFailure('PROVIDER_AUTH_FAILED', 503)];
        $this->post(self::TEST)->assertSessionHasErrors('course_generation');
        $this->assertSame(['failed', 'PROVIDER_AUTH_FAILED'], [DB::table('ai_requests')->orderByDesc('id')->value('status'), DB::table('ai_requests')->orderByDesc('id')->value('error_code')]);
        $this->get(self::PAGE)->assertInertia(fn (Assert $page) => $page->where('courseGeneration.connection.status', 'Needs attention'));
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
