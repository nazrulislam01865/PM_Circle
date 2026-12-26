<?php

namespace Tests\Feature\AI;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Str;
use Tests\TestCase;

final class AiManagementPresentationTest extends TestCase
{
    use RefreshDatabase;

    public function test_health_and_audit_history_are_paginated_and_read_only(): void
    {
        $this->withoutVite();
        Http::fake();
        $admin = User::factory()->create(['is_admin' => true, 'status' => 'active', 'email_verified_at' => now()]);
        for ($index = 0; $index < 32; $index++) {
            DB::table('ai_audit_events')->insert([
                'actor_id' => $admin->id, 'action' => 'credential.test',
                'subject_type' => 'ai_workspace_credentials', 'subject_id' => 0,
                'reason' => 'Environment credential api_key: PROVIDER_RATE_LIMITED', 'created_at' => now(),
            ]);
            DB::table('ai_requests')->insert([
                'request_uuid' => (string) Str::uuid(), 'feature_code' => 'pmp_explain',
                'model' => 'gpt-5-nano', 'provider' => 'openai', 'status' => 'failed',
                'payload_encrypted' => 'private-fixture', 'error_code' => 'PROVIDER_RATE_LIMITED',
                'created_at' => now(), 'updated_at' => now(),
            ]);
        }
        $this->actingAs($admin)->get('/pmwayadmin/ai/workspace/overview')->assertOk()
            ->assertInertia(fn ($page) => $page->component('admin/AiWorkspace')->has('credentials')->missing('healthEvents')->missing('failures'));
        $this->get('/pmwayadmin/ai/workspace/health')->assertOk()
            ->assertInertia(fn ($page) => $page->where('healthView', 'connections')->has('credentials')->missing('healthEvents')->missing('failures'));
        $this->get('/pmwayadmin/ai/workspace/health?view=events&page=2')->assertOk()
            ->assertInertia(fn ($page) => $page->where('healthView', 'events')->where('healthEvents.current_page', 2)
                ->has('healthEvents.data', 15)->where('healthEvents.next_page_url', fn ($url) => str_contains($url, 'view=events'))
                ->missing('credentials')->missing('failures'));
        $this->get('/pmwayadmin/ai/workspace/health?view=failures&page=2')->assertOk()
            ->assertInertia(fn ($page) => $page->where('healthView', 'failures')->where('failures.current_page', 2)
                ->has('failures.data', 15)->where('failures.next_page_url', fn ($url) => str_contains($url, 'view=failures'))
                ->missing('healthEvents')->missing('failures.data.0.payload_encrypted'));
        $this->get('/pmwayadmin/ai/workspace/audit?page=2')->assertOk()
            ->assertInertia(fn ($page) => $page->where('audit.current_page', 2)->has('audit.data', 15));
        $this->get('/pmwayadmin/ai/usage-management')->assertOk()
            ->assertInertia(fn ($page) => $page->where('audit', null));
        $this->get('/pmwayadmin/ai/usage-management?tab=reports&report=audit&audit_page=2')->assertOk()
            ->assertInertia(fn ($page) => $page->where('initialTab', 'reports')->where('initialReport', 'audit')
                ->where('audit.current_page', 2)->has('audit.data', 15)
                ->where('audit.next_page_url', fn ($url) => str_contains($url, 'report=audit') && str_contains($url, 'audit_page=3')));
        $this->get('/pmwayadmin/ai/workspace/features?view=prompts')->assertOk()
            ->assertInertia(fn ($page) => $page->where('featureView', 'prompts'));
        Http::assertNothingSent();
        $member = User::factory()->create(['is_admin' => false]);
        $this->actingAs($member)->get('/pmwayadmin/ai/workspace/health?view=events')->assertForbidden();
        $this->get('/pmwayadmin/ai/workspace/audit')->assertForbidden();
        $this->get('/pmwayadmin/ai/usage-management?tab=reports&report=audit')->assertForbidden();
    }
}
