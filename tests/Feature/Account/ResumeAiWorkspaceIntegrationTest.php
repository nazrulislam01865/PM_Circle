<?php

namespace Tests\Feature\Account;

use App\Domain\AI\Services\AiFeatureRouting;
use App\Domain\AI\Services\AiSubjectContext;
use App\Domain\AI\Services\ResumeExtractionSettings;
use App\Domain\AI\Support\AiFailure;
use App\Domain\Identity\Services\ResumeDocument;
use App\Models\User;
use App\Services\Resume\ResumeTextExtractor;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Http;
use Tests\TestCase;

final class ResumeAiWorkspaceIntegrationTest extends TestCase
{
    use RefreshDatabase;

    private function price(): void
    {
        config()->set(['pm-ai.allowed_models' => ['gpt-4.1-mini'], 'pm-ai.global_daily_budget_usd' => 10, 'pm-ai.resume_extract_api_key' => 'test-resume-key', 'pm-ai.resume_extract_enabled' => false]);
        DB::table('ai_model_prices')->insert(['model' => 'gpt-4.1-mini', 'effective_from' => now()->subDay(), 'input_usd_per_m' => 1, 'cached_input_usd_per_m' => 1, 'output_usd_per_m' => 1, 'created_at' => now(), 'updated_at' => now()]);
    }

    public function test_resume_group_monthly_token_limit_stops_direct_extraction_before_wallet_or_provider(): void
    {
        $this->price();
        Http::preventStrayRequests();
        config(['pm-ai.enabled' => true, 'pmwaypoint.release_stage' => 'free']);
        $user = User::factory()->create(['status' => 'active', 'onboarding_step' => 3, 'email_verified_at' => now()]);
        $admin = User::factory()->create(['is_admin' => true, 'status' => 'active']);
        $matrix = \App\Domain\Billing\Queries\ModuleAccess::baseline();
        $matrix['release_resume_ai'][0] = true;
        $matrix['resume'][0] = true;
        $matrix['resume_ai'][0] = [0, 1];
        DB::table('membership_module_access')->where('id', 1)->update(['published' => json_encode($matrix, JSON_THROW_ON_ERROR)]);
        app(\App\Domain\Billing\Queries\ModuleAccess::class)->forget();
        DB::table('ai_features')->where('code', 'resume_rewrite')->update(['credit_tariff' => 2]);
        $wallet = app(\App\Domain\AI\Services\AiCreditService::class);
        $wallet->grant($user->id, 'test', 'resume-group-quota-fixture', 100);
        DB::table('ai_workspace_feature_routes')->insert(['feature_code' => 'resume_extract', 'primary_model' => 'gpt-4.1-mini',
            'enabled_override' => true, 'output_token_limit' => 3000, 'strategy' => 'primary_only', 'created_at' => now(), 'updated_at' => now()]);
        $this->actingAs($admin)->putJson('/pmwayadmin/ai/usage-management/request-allowances', [
            'user_id' => $user->id, 'enabled' => true, 'feature' => 'group:resume', 'period' => 'month',
            'responses' => 10, 'output_tokens' => 4000, 'reason' => 'Monthly resume quota fixture',
        ])->assertOk();
        DB::table('ai_requests')->insert(['user_id' => $user->id, 'feature_code' => 'resume_rewrite', 'request_uuid' => (string) \Illuminate\Support\Str::uuid(),
            'status' => 'completed', 'model' => 'fixture', 'payload_encrypted' => 'fixture', 'created_at' => now(), 'updated_at' => now(), 'output_tokens' => 1001]);
        $this->mock(ResumeTextExtractor::class, fn ($mock) => $mock->shouldReceive('extractTemplate')->once()->andReturn(str_repeat('Candidate managed delivery. ', 5)));
        $this->actingAs($user)->postJson('/dashboard/resume-assistant/extract', ['resume' => UploadedFile::fake()->create('cv.pdf', 100, 'application/pdf'), 'use_ai' => true, 'ai_consent' => true])
            ->assertStatus(429)->assertJsonPath('code', 'MEMBER_PERIOD_LIMIT_REACHED');
        $this->assertDatabaseCount('ai_requests', 1);
        $this->assertDatabaseCount('ai_request_allocations', 0);
        $this->assertSame(0, $wallet->balance($user->id)['reserved']);
        $this->assertSame(0, $wallet->balance($user->id)['spent_lifetime']);
        Http::assertNothingSent();
    }

    public function test_workspace_can_configure_extraction_without_environment_model(): void
    {
        $this->price();
        $admin = User::factory()->create(['is_admin' => true, 'status' => 'active', 'email_verified_at' => now()]);
        DB::table('ai_admin_permissions')->insert(['user_id' => $admin->id, 'permission' => 'ai.manage_quotas', 'created_at' => now()]);
        $this->actingAs($admin)->putJson('/pmwayadmin/ai/workspace/features/resume_extract', ['primary_model' => 'gpt-4.1-mini', 'strategy' => 'primary_only', 'enabled' => true, 'request_daily_limit' => 2, 'output_token_limit' => 3000])->assertOk();
        app(AiFeatureRouting::class)->forget();
        $settings = app(ResumeExtractionSettings::class);
        $this->assertTrue($settings->enabled());
        $this->assertSame('gpt-4.1-mini', $settings->model());
        $this->assertSame(2, $settings->dailyLimit());
        $this->assertSame(3000, $settings->outputLimit());
    }

    public function test_consented_editor_extraction_uses_workspace_model_and_never_saves_cv(): void
    {
        $this->price();
        config()->set('pm-ai.enabled', true);
        $user = User::factory()->create(['status' => 'active', 'onboarding_step' => 3, 'email_verified_at' => now()]);
        $plan = DB::table('plans')->where('code', 'plus')->value('id') ?? DB::table('plans')->insertGetId(['code' => 'plus', 'name' => 'Plus', 'active' => true, 'created_at' => now(), 'updated_at' => now()]);
        $price = DB::table('plan_prices')->where('plan_id', $plan)->where('active', true)->value('id') ?? DB::table('plan_prices')->insertGetId(['plan_id' => $plan, 'months' => 1, 'amount_minor' => 1000, 'currency' => 'BDT', 'version' => 1, 'active' => true, 'created_at' => now(), 'updated_at' => now()]);
        DB::table('subscriptions')->insert(['user_id' => $user->id, 'plan_price_id' => $price, 'status' => 'active', 'starts_at' => now()->subDay(), 'ends_at' => now()->addMonth(), 'created_at' => now(), 'updated_at' => now()]);
        DB::table('ai_features')->where('code', 'resume_rewrite')->update(['credit_tariff' => 2]);
        app(\App\Domain\AI\Services\AiCreditService::class)->grant($user->id, 'test', 'extract-test', 100);
        DB::table('ai_workspace_feature_routes')->insert(['feature_code' => 'resume_extract', 'primary_model' => 'gpt-4.1-mini', 'enabled_override' => true, 'request_daily_limit' => 1, 'output_token_limit' => 3000, 'strategy' => 'primary_only', 'created_at' => now(), 'updated_at' => now()]);
        $this->mock(ResumeTextExtractor::class, fn ($mock) => $mock->shouldReceive('extractTemplate')->once()->andReturn(str_repeat('Example candidate coordinates delivery. ', 4)));
        $document = array_fill_keys(ResumeDocument::CONTACT, '');
        foreach (ResumeDocument::SECTIONS as $section => $keys) $document[$section] = [];
        $document['projects'] = [['title' => 'Example project']];
        Http::fake(['*api.openai.com/v1/responses' => Http::response(['status' => 'completed', 'usage' => ['input_tokens' => 100, 'output_tokens' => 80], 'output' => [['content' => [['type' => 'output_text', 'text' => json_encode(['fields' => ['name' => 'Example candidate', 'role' => '', 'company' => '', 'location' => '', 'summary' => 'Coordinates delivery.'], 'document' => $document])]]]]])]);
        $this->actingAs($user)->postJson('/dashboard/resume-assistant/extract', ['resume' => UploadedFile::fake()->create('cv.pdf', 100, 'application/pdf'), 'use_ai' => true])->assertUnprocessable();
        Http::assertNothingSent();
        $this->postJson('/dashboard/resume-assistant/extract', ['resume' => UploadedFile::fake()->create('cv.pdf', 100, 'application/pdf'), 'use_ai' => true, 'ai_consent' => true])->assertOk()->assertJsonPath('document.projects.0.title', 'Example project')->assertJsonPath('credits_charged', 1);
        Http::assertSent(fn ($request) => $request->hasHeader('Authorization', 'Bearer test-resume-key') && $request['model'] === 'gpt-4.1-mini' && $request['store'] === false);
        $this->assertDatabaseHas('ai_requests', ['feature_code' => 'resume_extract', 'user_id' => $user->id, 'status' => 'completed', 'input_tokens' => 100, 'output_tokens' => 80, 'final_charge' => 1]);
        $this->assertDatabaseMissing('profile_resumes', ['user_id' => $user->id]);
    }

    public function test_queued_resume_extraction_is_private_and_charges_only_on_success(): void
    {
        $this->price();
        config()->set('pm-ai.enabled', true);
        $user = User::factory()->create(['status' => 'active', 'onboarding_step' => 3, 'email_verified_at' => now()]);
        $plan = DB::table('plans')->where('code', 'plus')->value('id') ?? DB::table('plans')->insertGetId(['code' => 'plus', 'name' => 'Plus', 'active' => true, 'created_at' => now(), 'updated_at' => now()]);
        $price = DB::table('plan_prices')->where('plan_id', $plan)->where('active', true)->value('id') ?? DB::table('plan_prices')->insertGetId(['plan_id' => $plan, 'months' => 1, 'amount_minor' => 1000, 'currency' => 'BDT', 'version' => 1, 'active' => true, 'created_at' => now(), 'updated_at' => now()]);
        DB::table('subscriptions')->insert(['user_id' => $user->id, 'plan_price_id' => $price, 'status' => 'active', 'starts_at' => now()->subDay(), 'ends_at' => now()->addMonth(), 'created_at' => now(), 'updated_at' => now()]);
        DB::table('ai_features')->where('code', 'resume_rewrite')->update(['credit_tariff' => 2]);
        app(\App\Domain\AI\Services\AiCreditService::class)->grant($user->id, 'test', 'queued-extract-test', 100);
        DB::table('ai_workspace_feature_routes')->insert(['feature_code' => 'resume_extract', 'primary_model' => 'gpt-4.1-mini', 'enabled_override' => true, 'request_daily_limit' => 1, 'output_token_limit' => 3000, 'strategy' => 'primary_only', 'created_at' => now(), 'updated_at' => now()]);
        $this->mock(ResumeTextExtractor::class, fn ($mock) => $mock->shouldReceive('extractTemplate')->once()->andReturn(str_repeat('Example candidate coordinates delivery. ', 4)));
        $document = array_fill_keys(ResumeDocument::CONTACT, '');
        foreach (ResumeDocument::SECTIONS as $section => $keys) $document[$section] = [];
        $document['projects'] = [['title' => 'Example project']];
        Http::fake(['*api.openai.com/v1/responses' => Http::response(['status' => 'completed', 'usage' => ['input_tokens' => 100, 'output_tokens' => 80], 'output' => [['content' => [['type' => 'output_text', 'text' => json_encode(['fields' => ['name' => 'Example candidate', 'role' => '', 'company' => '', 'location' => '', 'summary' => 'Coordinates delivery.'], 'document' => $document])]]]]])]);
        \Illuminate\Support\Facades\Bus::fake([\App\Jobs\ExtractResumeDraft::class]);
        $response = $this->actingAs($user)->postJson('/dashboard/resume-assistant/extract', ['resume' => UploadedFile::fake()->create('cv.pdf', 100, 'application/pdf'), 'use_ai' => true, 'ai_consent' => true])->assertAccepted()->assertJsonPath('status', 'queued');
        $id = $response->json('import_id');
        $path = '/dashboard/resume-assistant/extract/'.$id;
        Http::assertNothingSent();
        $this->assertDatabaseMissing('ai_requests', ['feature_code' => 'resume_extract', 'user_id' => $user->id]);
        $this->getJson($path)->assertAccepted()->assertJsonPath('status', 'queued');
        $other = User::factory()->create(['status' => 'active', 'onboarding_step' => 3, 'email_verified_at' => now()]);
        $this->actingAs($other)->getJson($path)->assertNotFound();
        $this->actingAs($user);
        $job = null;
        \Illuminate\Support\Facades\Bus::assertDispatched(\App\Jobs\ExtractResumeDraft::class, function ($queued) use (&$job, $user, $id) {
            $job = $queued;
            return $queued->memberId === $user->id && $queued->importId === $id && $queued->queue === config('pm-ai.resume_extract_queue');
        });
        $this->assertStringNotContainsString('Example candidate coordinates delivery', serialize($job));
        $this->assertStringNotContainsString('Example candidate coordinates delivery', \Illuminate\Support\Facades\Cache::get('pm:resume-import:'.$user->id.':'.$id));
        app()->call([$job, 'handle']);
        app()->call([$job, 'handle']); // A duplicate delivery must not repeat the paid call.
        Http::assertSentCount(1);
        $this->getJson($path)->assertOk()->assertJsonPath('document.projects.0.title', 'Example project')->assertJsonPath('credits_charged', 1);
        $this->assertDatabaseHas('ai_requests', ['feature_code' => 'resume_extract', 'user_id' => $user->id, 'status' => 'completed', 'final_charge' => 1]);
        $this->assertDatabaseMissing('profile_resumes', ['user_id' => $user->id]);
    }

    public function test_incomplete_extraction_releases_member_credits_and_records_reason(): void
    {
        $this->price();
        config()->set('pm-ai.enabled', true);
        $user = User::factory()->create(['status' => 'active', 'onboarding_step' => 3, 'email_verified_at' => now()]);
        $plan = DB::table('plans')->where('code', 'plus')->value('id') ?? DB::table('plans')->insertGetId(['code' => 'plus', 'name' => 'Plus', 'active' => true, 'created_at' => now(), 'updated_at' => now()]);
        $price = DB::table('plan_prices')->where('plan_id', $plan)->where('active', true)->value('id') ?? DB::table('plan_prices')->insertGetId(['plan_id' => $plan, 'months' => 1, 'amount_minor' => 1000, 'currency' => 'BDT', 'version' => 1, 'active' => true, 'created_at' => now(), 'updated_at' => now()]);
        DB::table('subscriptions')->insert(['user_id' => $user->id, 'plan_price_id' => $price, 'status' => 'active', 'starts_at' => now()->subDay(), 'ends_at' => now()->addMonth(), 'created_at' => now(), 'updated_at' => now()]);
        DB::table('ai_features')->where('code', 'resume_rewrite')->update(['credit_tariff' => 2]);
        $credits = app(\App\Domain\AI\Services\AiCreditService::class);
        $credits->grant($user->id, 'test', 'incomplete-extract-test', 100);
        DB::table('ai_workspace_feature_routes')->insert(['feature_code' => 'resume_extract', 'primary_model' => 'gpt-4.1-mini', 'enabled_override' => true, 'output_token_limit' => 6000, 'strategy' => 'primary_only', 'created_at' => now(), 'updated_at' => now()]);
        $this->mock(ResumeTextExtractor::class, fn ($mock) => $mock->shouldReceive('extractTemplate')->once()->andReturn(str_repeat('Example candidate coordinates delivery. ', 4)));
        Http::fake(['*api.openai.com/v1/responses' => Http::response(['status' => 'incomplete', 'incomplete_details' => ['reason' => 'max_output_tokens'], 'usage' => ['input_tokens' => 100, 'output_tokens' => 6000], 'output' => []])]);
        $this->actingAs($user)->postJson('/dashboard/resume-assistant/extract', ['resume' => UploadedFile::fake()->create('cv.pdf', 100, 'application/pdf'), 'use_ai' => true, 'ai_consent' => true])->assertUnprocessable()->assertJsonPath('code', 'EXTRACTION_OUTPUT_LIMIT');
        $this->assertDatabaseHas('ai_requests', ['feature_code' => 'resume_extract', 'user_id' => $user->id, 'status' => 'failed', 'error_code' => 'EXTRACTION_OUTPUT_LIMIT', 'final_charge' => 0, 'output_tokens' => 6000]);
        $this->assertSame(100, $credits->balance($user->id)['available']);
        $this->assertSame(0, $credits->balance($user->id)['reserved']);
        Http::assertSentCount(1);
    }

    public function test_provider_rejection_records_specific_code_and_releases_member_credits(): void
    {
        $this->price();
        config()->set('pm-ai.enabled', true);
        $user = User::factory()->create(['status' => 'active', 'onboarding_step' => 3, 'email_verified_at' => now()]);
        $plan = DB::table('plans')->where('code', 'plus')->value('id') ?? DB::table('plans')->insertGetId(['code' => 'plus', 'name' => 'Plus', 'active' => true, 'created_at' => now(), 'updated_at' => now()]);
        $price = DB::table('plan_prices')->where('plan_id', $plan)->where('active', true)->value('id') ?? DB::table('plan_prices')->insertGetId(['plan_id' => $plan, 'months' => 1, 'amount_minor' => 1000, 'currency' => 'BDT', 'version' => 1, 'active' => true, 'created_at' => now(), 'updated_at' => now()]);
        DB::table('subscriptions')->insert(['user_id' => $user->id, 'plan_price_id' => $price, 'status' => 'active', 'starts_at' => now()->subDay(), 'ends_at' => now()->addMonth(), 'created_at' => now(), 'updated_at' => now()]);
        DB::table('ai_features')->where('code', 'resume_rewrite')->update(['credit_tariff' => 2]);
        $credits = app(\App\Domain\AI\Services\AiCreditService::class);
        $credits->grant($user->id, 'test', 'rejected-extract-test', 100);
        DB::table('ai_workspace_feature_routes')->insert(['feature_code' => 'resume_extract', 'primary_model' => 'gpt-4.1-mini', 'enabled_override' => true, 'output_token_limit' => 6000, 'strategy' => 'primary_only', 'created_at' => now(), 'updated_at' => now()]);
        $this->mock(ResumeTextExtractor::class, fn ($mock) => $mock->shouldReceive('extractTemplate')->once()->andReturn(str_repeat('Example candidate coordinates delivery. ', 4)));
        Http::fake(['*api.openai.com/v1/responses' => Http::response(['error' => ['code' => 'invalid_json_schema', 'param' => 'text.format.schema', 'message' => 'Private provider error text']], 400)]);
        $response = $this->actingAs($user)->postJson('/dashboard/resume-assistant/extract', ['resume' => UploadedFile::fake()->create('cv.pdf', 100, 'application/pdf'), 'use_ai' => true, 'ai_consent' => true])->assertStatus(503)->assertJsonPath('code', 'EXTRACTION_SCHEMA_REJECTED');
        $this->assertStringNotContainsString('Private provider error text', $response->getContent());
        $this->assertDatabaseHas('ai_requests', ['feature_code' => 'resume_extract', 'user_id' => $user->id, 'status' => 'failed', 'error_code' => 'EXTRACTION_SCHEMA_REJECTED', 'final_charge' => 0]);
        $this->assertSame(100, $credits->balance($user->id)['available']);
        $this->assertSame(0, $credits->balance($user->id)['reserved']);
        Http::assertSentCount(1);
    }

    public function test_editor_draft_context_requires_consent_and_does_not_need_uploaded_resume(): void
    {
        $user = User::factory()->create();
        $context = app(AiSubjectContext::class);
        try {
            $context->resolve($user, 'resume_rewrite', ['draft' => true, 'section' => 'Professional summary'], 'Managed delivery schedules.', false);
            $this->fail('Consent is required.');
        } catch (AiFailure $e) {
            $this->assertSame('CONSENT_REQUIRED', $e->safeCode);
        }
        $result = $context->resolve($user, 'resume_rewrite', ['draft' => true, 'section' => 'Professional summary'], 'Managed delivery schedules.', true);
        $this->assertSame('resume_editor_draft', $result['subject_type']);
        $this->assertNull($result['subject_id']);
        $this->assertSame('Managed delivery schedules.', $result['context']['resume_excerpt']);
    }
    public function test_editor_rewrite_targets_are_explicit_and_field_scoped(): void
    {
        $user = User::factory()->create();
        $context = app(AiSubjectContext::class);
        $labels = ['Professional summary', 'Responsibilities', 'Education highlights', 'Education courses',
            'Research details', 'Project details', 'Skills', 'Interest details', 'Language proficiency', 'Certification details'];
        foreach ($labels as $section) {
            $result = $context->resolve($user, 'resume_rewrite', ['draft' => true, 'section' => $section], 'Original field text.', true);
            $this->assertSame('resume_editor_draft', $result['subject_type']);
            $this->assertSame($section, $result['context']['section']);
            $this->assertSame('Original field text.', $result['context']['resume_excerpt']);
        }
        try {
            $context->resolve($user, 'resume_rewrite', ['draft' => true, 'section' => 'Account email'], 'Original field text.', true);
            $this->fail('Unexpected rewrite targets must be rejected.');
        } catch (AiFailure $error) {
            $this->assertSame('RESUME_SECTION_REQUIRED', $error->safeCode);
        }
    }

    public function test_related_writing_facts_are_optional_consent_bound_and_counted_in_input_limit(): void
    {
        $user = User::factory()->create();
        $context = app(AiSubjectContext::class);
        $subject = ['draft' => true, 'section' => 'Responsibilities', 'resume_facts' => 'Technical skills: Jira'];
        $text = "Track project work.\nPrepare weekly reports.";
        $result = $context->resolve($user, 'resume_rewrite', $subject, $text, true);
        $this->assertSame($text, $result['context']['resume_excerpt']);
        $this->assertSame('Technical skills: Jira', $result['context']['related_resume_facts']);
        $this->assertSame(mb_strlen($text) + mb_strlen($subject['resume_facts']), $result['context']['estimated_input_chars']);
        $this->assertArrayNotHasKey('related_resume_facts', $context->resolve($user, 'resume_rewrite', ['draft' => true, 'section' => 'Responsibilities'], $text, true)['context']);
        $this->assertArrayNotHasKey('related_resume_facts', $context->resolve($user, 'resume_analyze', $subject, $text, true)['context']);
        foreach ([[$subject, $text, false, 'CONSENT_REQUIRED'], [array_replace($subject, ['resume_facts' => str_repeat('a', 1501)]), $text, true, 'MESSAGE_TOO_LONG'], [array_replace($subject, ['resume_facts' => str_repeat('a', 1001)]), str_repeat('b', 4000), true, 'MESSAGE_TOO_LONG']] as [$input, $message, $consent, $expected]) {
            try {
                $context->resolve($user, 'resume_rewrite', $input, $message, $consent);
                $this->fail('Invalid context was accepted.');
            } catch (AiFailure $failure) {
                $this->assertSame($expected, $failure->safeCode);
            }
        }
    }

    public function test_cv_wide_context_is_consent_bound_and_included_in_existing_input_budget(): void
    {
        $user = User::factory()->create();
        $service = app(AiSubjectContext::class);
        $subject = ['draft' => true, 'section' => 'Responsibilities', 'resume_context' => "education entry 1: Computer Science\nskills entry 1: Jira"];
        $text = 'Track project work.';
        $context = $service->resolve($user, 'resume_rewrite', $subject, $text, true)['context'];
        $this->assertSame($subject['resume_context'], $context['whole_resume_context']);
        $this->assertSame(mb_strlen($text) + mb_strlen($subject['resume_context']), $context['estimated_input_chars']);
        $this->assertArrayNotHasKey('whole_resume_context', $service->resolve($user, 'resume_analyze', $subject, $text, true)['context']);
        foreach ([[$subject, false, 'CONSENT_REQUIRED'], [array_replace($subject, ['resume_context' => str_repeat('a', 4998)]), true, 'MESSAGE_TOO_LONG'], [array_replace($subject, ['resume_facts' => 'Legacy facts']), true, 'SUBJECT_NOT_ACCESSIBLE']] as [$input, $consent, $expected]) {
            try {
                $service->resolve($user, 'resume_rewrite', $input, $text, $consent);
                $this->fail('Invalid context was accepted.');
            } catch (AiFailure $failure) {
                $this->assertSame($expected, $failure->safeCode);
            }
        }
    }

    public function test_http_validation_accepts_related_facts_only_for_field_level_resume_writing(): void
    {
        $rules = (new \App\Http\Requests\AI\StartAiRequestRequest())->rules();
        $input = ['client_request_key' => (string) \Illuminate\Support\Str::uuid(), 'feature' => 'resume_rewrite', 'subject' => ['draft' => true, 'section' => 'Responsibilities', 'resume_facts' => 'Jira'], 'message' => 'Track work.', 'consent' => true, 'accepted_max_credits' => 1];
        $this->assertTrue(\Illuminate\Support\Facades\Validator::make($input, $rules)->passes());
        $input['feature'] = 'resume_analyze';
        $this->assertTrue(\Illuminate\Support\Facades\Validator::make($input, $rules)->fails());
        $input['feature'] = 'resume_rewrite';
        $input['subject']['draft'] = false;
        $this->assertTrue(\Illuminate\Support\Facades\Validator::make($input, $rules)->fails());
    }


    public function test_inline_writing_request_passes_cv_context_and_coaching_contract_to_provider_once(): void
    {
        \Illuminate\Support\Facades\Queue::fake();
        config()->set(['pm-ai.enabled' => true, 'pm-ai.api_key' => 'synthetic-test-key']);
        $this->price();
        $user = User::factory()->create(['status' => 'active', 'onboarding_step' => 3, 'email_verified_at' => now()]);
        $plan = DB::table('plans')->where('code', 'plus')->value('id') ?? DB::table('plans')->insertGetId(['code' => 'plus', 'name' => 'Plus', 'active' => true, 'created_at' => now(), 'updated_at' => now()]);
        $price = DB::table('plan_prices')->where('plan_id', $plan)->where('active', true)->value('id') ?? DB::table('plan_prices')->insertGetId(['plan_id' => $plan, 'months' => 1, 'amount_minor' => 1000, 'currency' => 'BDT', 'version' => 1, 'active' => true, 'created_at' => now(), 'updated_at' => now()]);
        DB::table('subscriptions')->insert(['user_id' => $user->id, 'plan_price_id' => $price, 'status' => 'active', 'starts_at' => now()->subDay(), 'ends_at' => now()->addMonth(), 'created_at' => now(), 'updated_at' => now()]);
        DB::table('ai_features')->where('code', 'resume_rewrite')->update(['enabled' => true, 'model' => 'gpt-4.1-mini', 'min_plan' => 'plus', 'credit_tariff' => 1, 'daily_limit' => 0]);
        // Simulate stale legacy limits: neither may prevent spending shared credits.
        DB::table('ai_workspace_feature_routes')->updateOrInsert(['feature_code' => 'resume_rewrite'], ['daily_usd' => 0, 'strategy' => 'primary_only', 'created_at' => now(), 'updated_at' => now()]);
        app(\App\Domain\AI\Services\AiCreditService::class)->grant($user->id, 'test', 'resume-coaching-test', 100, now()->addWeek());
        $provider = new class implements \App\Domain\AI\Contracts\AiProvider {
            public array $calls = [];
            public function generate(string $model, string $instructions, array $context, array $schema, int $maxOutputTokens, bool $useExternalModeration = true): array
            {
                $this->calls[] = [$instructions, $context, $useExternalModeration];
                return ['id' => 'synthetic-coaching', 'model' => $model, 'result' => ['suggested_text' => "- Track work in Jira.\n- Prepare weekly reports.", 'reason' => "Specify the reporting audience.\nAdd a measurable outcome if verified."], 'input_tokens' => 3500, 'cached_tokens' => 0, 'output_tokens' => 50, 'generation_tokens' => 1250];
            }
        };
        $this->app->instance(\App\Domain\AI\Contracts\AiProvider::class, $provider);
        $payload = ['client_request_key' => (string) \Illuminate\Support\Str::uuid(), 'feature' => 'resume_rewrite', 'subject' => ['draft' => true, 'section' => 'Responsibilities', 'resume_context' => 'skills entry 1: Technical skills: Jira'], 'message' => "- Track work.\n- Prepare weekly reports.", 'consent' => true, 'accepted_credit_rate' => 1, 'accepted_max_credits' => 100];
        $gateway = app(\App\Domain\AI\Services\AiGateway::class);
        $before = app(\App\Domain\AI\Services\AiCreditService::class)->balance($user->id);
        $receipt = $gateway->submit($user, $payload);
        $this->assertGreaterThan(2, $receipt['credits_reserved']);
        $this->assertSame($receipt['request_id'], $gateway->submit($user, $payload)['request_id']);
        $row = DB::table('ai_requests')->where('request_uuid', $receipt['request_id'])->first();
        $this->assertDatabaseHas('ai_resume_consents', ['request_id' => $row->id, 'user_id' => $user->id, 'consent_version' => 'ai-resume-draft-v3']);
        // A rate change after admission must not affect this accepted request.
        DB::table('ai_features')->where('code', 'resume_rewrite')->update(['credit_tariff' => 5]);
        app(\App\Domain\AI\Services\AiExecutionService::class)->execute($row->id);
        app(\App\Domain\AI\Services\AiExecutionService::class)->execute($row->id);
        $this->assertCount(1, $provider->calls);
        [$instructions, $context, $moderated] = $provider->calls[0];
        $this->assertStringContainsString(\App\Domain\AI\Services\ResumeWritingGuidance::INSTRUCTIONS, $instructions);
        $this->assertSame('skills entry 1: Technical skills: Jira', $context['context']['whole_resume_context']);
        $this->assertTrue($moderated);
        $this->assertDatabaseHas('ai_requests', ['id' => $row->id, 'status' => 'completed', 'final_charge' => 2]);
        $this->assertSame($before['spent_lifetime'] + 2, app(\App\Domain\AI\Services\AiCreditService::class)->balance($user->id)['spent_lifetime']);
        $this->assertSame(0, app(\App\Domain\AI\Services\AiCreditService::class)->balance($user->id)['reserved']);
        $this->assertDatabaseHas('ai_request_allocations', ['request_id' => $row->id, 'charged_amount' => 2, 'released_amount' => $receipt['credits_reserved'] - 2]);
        $this->assertDatabaseMissing('profile_resumes', ['user_id' => $user->id]);
        $this->assertDatabaseMissing('ai_resume_drafts', ['user_id' => $user->id]);
    }

}
