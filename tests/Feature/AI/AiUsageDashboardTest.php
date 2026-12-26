<?php

namespace Tests\Feature\AI;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

final class AiUsageDashboardTest extends TestCase
{
    use RefreshDatabase;

    private function administrator(array $permissions): User
    {
        $admin = User::factory()->create([
            'is_admin' => true, 'status' => 'active', 'email_verified_at' => now(),
        ]);
        foreach ($permissions as $permission) {
            DB::table('ai_admin_permissions')->insert([
                'user_id' => $admin->id, 'permission' => $permission,
                'created_at' => now(),
            ]);
        }
        return $admin;
    }

    public function test_ineligible_accounts_cannot_access_ai_allocations_even_with_old_grants(): void
    {
        $this->withoutVite();
        foreach ([
            User::factory()->create(['is_admin' => false]),
            User::factory()->unverified()->create(['is_admin' => true]),
            User::factory()->create(['is_admin' => true, 'status' => 'suspended']),
        ] as $actor) {
            foreach (['ai.view_reports', 'ai.manage_quotas', 'ai.manage_credits'] as $permission) {
                DB::table('ai_admin_permissions')->insert([
                    'user_id' => $actor->id, 'permission' => $permission, 'created_at' => now(),
                ]);
            }
            $this->actingAs($actor)->get('/pmwayadmin/ai/usage-management')->assertForbidden();
            $this->getJson('/pmwayadmin/ai/usage-management/members?q=test')->assertForbidden();
            $this->postJson('/pmwayadmin/ai/chat-limits/policies', [])->assertForbidden();
            $this->postJson('/pmwayadmin/ai/allowances', [])->assertForbidden();
            $this->postJson('/pmwayadmin/ai/credits/grants', [])->assertForbidden();
            $this->getJson('/pmwayadmin/ai/credits/reconciliation')->assertForbidden();
        }
    }

    public function test_active_verified_admin_has_full_allocation_access_without_separate_grants(): void
    {
        $this->withoutVite();
        $admin = $this->administrator([]);
        $this->actingAs($admin)->get('/pmwayadmin/ai/usage-management')
            ->assertOk()->assertInertia(fn ($page) => $page
                ->component('admin/AiUsageManagement')
                ->where('capabilities.quotas', true)
                ->where('capabilities.credits', true)
                ->has('byFeature')
                ->where('providerUsage.calls', 0)
                ->where('configuration.execution.max_additional_attempts', 2)
            );
        $this->getJson('/pmwayadmin/ai/usage-management/members?q=test')->assertOk();
        $this->getJson('/pmwayadmin/ai/credits/reconciliation')->assertOk()->assertJsonPath('auto_repaired', false);
        $this->postJson('/pmwayadmin/ai/chat-limits/policies', [])->assertStatus(410);
        $this->assertDatabaseMissing('ai_admin_permissions', ['user_id' => $admin->id]);
    }

    public function test_quota_admin_can_search_and_preview_one_member_without_private_prompts(): void
    {
        $this->withoutVite();
        $admin = $this->administrator([]);
        $member = User::factory()->create([
            'name' => 'Jordan Example', 'email' => 'jordan@example.test', 'is_admin' => false,
        ]);
        $this->actingAs($admin)->getJson('/pmwayadmin/ai/usage-management/members?q=jordan')
            ->assertOk()->assertJsonPath('members.0.id', $member->id);
        $this->getJson('/pmwayadmin/ai/usage-management/members?q=x')->assertUnprocessable();
        $this->getJson('/pmwayadmin/ai/usage-management/members/'.$member->id)
            ->assertOk()->assertJsonPath('member.email', 'jordan@example.test')
            ->assertJsonPath('plan', 'free')
            ->assertJsonPath('concurrent.pending', 0)
            ->assertJsonMissingPath('member.password');
    }

    public function test_member_search_finds_admin_accounts_and_treats_wildcards_literally(): void
    {
        $admin = $this->administrator([]);
        $admin->update(['name' => 'Nazrul Example']);
        $member = User::factory()->create(['name' => 'Nazrul Member', 'is_admin' => false]);
        $this->actingAs($admin)->getJson('/pmwayadmin/ai/usage-management/members?q=NAZRUL')
            ->assertOk()->assertJsonCount(2, 'members')
            ->assertJsonFragment(['id' => $admin->id, 'is_admin' => true])
            ->assertJsonFragment(['id' => $member->id, 'is_admin' => false]);
        $this->getJson('/pmwayadmin/ai/usage-management/members?q=%25%25')->assertOk()->assertJsonCount(0, 'members');
        $this->getJson('/pmwayadmin/ai/usage-management/members/'.$admin->id)->assertOk()
            ->assertJsonPath('member.is_admin', true)->assertJsonPath('can_sync_allowance', false)
            ->assertJsonMissingPath('member.password');
        $this->postJson('/pmwayadmin/ai/usage-management/members/'.$admin->id.'/sync-allowance')->assertUnprocessable();
    }

    public function test_admin_can_set_replace_and_revoke_shared_member_restriction(): void
    {
        config(['pm-ai.hard_chat_concurrent' => 3]);
        $admin = $this->administrator([]);
        $member = User::factory()->create(['is_admin' => false]);
        $policy = \App\Domain\AI\Services\AiMemberConcurrency::class;
        $this->actingAs($admin)->putJson('/pmwayadmin/ai/concurrency/plans', [
            'revision' => $policy::settings()['revision'], 'limits' => ['free' => 2, 'plus' => 2, 'pro' => 3],
        ])->assertOk();
        $url = '/pmwayadmin/ai/usage-management/members/'.$member->id.'/concurrency';
        $this->actingAs($member)->putJson($url, ['max_concurrent' => 0, 'reason' => 'Pause'])->assertForbidden();
        $this->actingAs($admin)->putJson($url, ['max_concurrent' => 3, 'reason' => 'Above plan'])->assertUnprocessable();
        $this->putJson($url, ['max_concurrent' => 0, 'reason' => 'Pause'])->assertOk();
        $this->assertSame(0, $policy::limit($member->id, 'free'));
        $this->putJson($url, ['max_concurrent' => 1, 'reason' => 'Resume with restriction'])->assertOk();
        $this->assertSame(1, $policy::limit($member->id, 'free'));
        $this->assertSame(1, DB::table('ai_chat_user_overrides')->where('user_id', $member->id)->where('status', 'active')->count());
        $id = DB::table('ai_chat_user_overrides')->where('user_id', $member->id)->where('status', 'active')->value('id');
        $this->getJson('/pmwayadmin/ai/usage-management/members/'.$member->id)->assertOk()
            ->assertJsonPath('concurrent.limit', 1)->assertJsonPath('plan_concurrency', 2)
            ->assertJsonPath('overrides.0.id', $id);
        $this->postJson('/pmwayadmin/ai/chat-limits/overrides/'.$id.'/revoke', ['reason' => 'Restore plan'])->assertOk();
        $this->assertSame(2, $policy::limit($member->id, 'free'));
        $this->assertSame(2, DB::table('ai_audit_events')->where('action', 'chat_override.concurrency')->count());
    }

    public function test_central_concurrency_is_versioned_and_audited(): void
    {
        config(['pm-ai.hard_chat_concurrent' => 3]);
        $this->actingAs($this->administrator([]));
        $policy = \App\Domain\AI\Services\AiMemberConcurrency::class;
        $limits = ['free' => 1, 'plus' => 2, 'pro' => 3];
        $this->putJson('/pmwayadmin/ai/concurrency/plans', ['revision' => $policy::settings()['revision'], 'limits' => $limits])->assertOk();
        $this->assertSame($limits, $policy::settings()['limits']);
        $this->assertDatabaseHas('ai_chat_limit_policies', ['plan_code' => 'plus', 'feature_scope' => $policy::SCOPE, 'max_concurrent' => 2]);
        $this->assertGreaterThan(0, DB::table('ai_audit_events')->where('action', 'chat_concurrency.publish')->count());
    }

    public function test_short_reason_for_credit_adjustment_remains_audited(): void
    {
        $admin = $this->administrator([]);
        $member = User::factory()->create(['is_admin' => false]);
        $this->actingAs($admin);

        $grant = [
            'user_id' => $member->id, 'credits' => 4,
            'external_reference' => 'g12', 'reason' => 'ok',
        ];
        $this->postJson('/pmwayadmin/ai/credits/grants', $grant)->assertCreated()
            ->assertJsonPath('created', true);
        $this->postJson('/pmwayadmin/ai/credits/grants', $grant)->assertOk()
            ->assertJsonPath('created', false);
        $this->assertDatabaseHas('ai_credit_wallets', ['user_id' => $member->id, 'available' => 4]);
        $this->postJson('/pmwayadmin/ai/credits/grants', [
            ...$grant, 'external_reference' => 'g13', 'reason' => '',
        ])->assertUnprocessable();
        $this->assertSame(1, DB::table('ai_audit_events')->where('action', 'credits.grant')->count());
    }

    public function test_retired_policy_and_override_endpoints_reject_mutations(): void
    {
        $this->actingAs($this->administrator([]));
        $this->postJson('/pmwayadmin/ai/chat-limits/policies', ['plan_code' => 'plus'])->assertStatus(410);
        $this->postJson('/pmwayadmin/ai/chat-limits/overrides', ['max_cycle_tokens' => 50000])->assertStatus(410);
    }

    public function test_server_console_permission_provision_is_explicit_and_idempotent(): void
    {
        $admin = $this->administrator([]);
        $this->artisan('pm-ai:authorize-usage-admin', ['email' => $admin->email])->assertExitCode(1);
        $this->artisan('pm-ai:authorize-usage-admin', [
            'email' => $admin->email, '--confirm' => true,
        ])->assertExitCode(0);
        $this->artisan('pm-ai:authorize-usage-admin', [
            'email' => $admin->email, '--confirm' => true,
        ])->assertExitCode(0);
        $this->assertSame(2, DB::table('ai_admin_permissions')->where('user_id', $admin->id)->count());
        $this->assertSame(2, DB::table('ai_audit_events')->where('action', 'permission.grant')->count());
    }

    public function test_admin_can_save_immediate_plan_credits_without_changing_existing_wallets(): void
    {
        $admin = $this->administrator([]);
        $member = User::factory()->create(['is_admin' => false]);
        $this->actingAs($admin);
        $this->postJson('/pmwayadmin/ai/credits/grants', [
            'user_id' => $member->id, 'credits' => 20,
            'external_reference' => 'test-existing-wallet', 'reason' => 'Existing balance',
        ])->assertCreated();
        $this->postJson('/pmwayadmin/ai/allowances', [
            'plan_code' => 'plus', 'monthly_credits' => 120, 'reason' => 'New allowance',
        ])->assertCreated();
        $this->postJson('/pmwayadmin/ai/allowances', [
            'plan_code' => 'pro', 'monthly_credits' => 300, 'reason' => 'New allowance',
        ])->assertCreated();
        $this->assertDatabaseHas('ai_plan_allowances', ['plan_code' => 'plus', 'monthly_credits' => 120]);
        $this->assertDatabaseHas('ai_plan_allowances', ['plan_code' => 'pro', 'monthly_credits' => 300]);
        $this->assertTrue(DB::table('ai_plan_allowances')->where('plan_code', 'plus')
            ->where('monthly_credits', 120)->where('active_from_utc', '<=', now())->exists());
        $this->assertDatabaseHas('ai_credit_wallets', ['user_id' => $member->id, 'available' => 20]);
        $this->getJson('/pmwayadmin/ai/usage-management/members/'.$member->id)
            ->assertOk()->assertJsonPath('wallet.available', 20)->assertJsonPath('grants.0.total', 20);
        $this->postJson('/pmwayadmin/ai/chat-limits/policies', [])->assertStatus(410);
        $this->assertDatabaseMissing('ai_admin_permissions', ['user_id' => $admin->id]);
    }

    public function test_combined_plan_configuration_saves_flags_and_concurrency_atomically(): void
    {
        config()->set('pm-ai.hard_chat_concurrent', 3);
        $admin = $this->administrator([]);
        $policy = \App\Domain\AI\Services\AiAllowancePolicy::class;
        $concurrency = \App\Domain\AI\Services\AiMemberConcurrency::class;
        $payload = [
            'allowances' => ['revision' => $policy::revision($policy::current()),
                'amounts' => ['free' => 1234, 'plus' => 4321, 'pro' => 8765],
                'allocation' => ['plus' => ['auto_issue' => false, 'include_complimentary' => true],
                    'pro' => ['auto_issue' => true, 'include_complimentary' => false]]],
            'concurrency' => ['revision' => $concurrency::settings()['revision'], 'limits' => ['free' => 1, 'plus' => 2, 'pro' => 3]],
        ];
        $count = DB::table('ai_plan_allowances')->count();
        $url = '/pmwayadmin/ai/plan-configuration';
        $this->actingAs($admin)->putJson($url, [...$payload, 'concurrency' => [...$payload['concurrency'], 'revision' => str_repeat('0', 64)]])->assertUnprocessable();
        $this->assertSame($count, DB::table('ai_plan_allowances')->count());
        $this->putJson($url, $payload)->assertOk();
        $this->assertSame($payload['allowances']['amounts'], $policy::amounts($policy::current()));
        $this->assertSame($payload['allowances']['allocation'], $policy::allocationOptions($policy::current()));
        $this->assertSame($payload['concurrency']['limits'], $concurrency::settings()['limits']);
        $this->putJson($url, $payload)->assertUnprocessable();
    }

    public function test_shared_plan_allowances_save_atomically_without_publishing_module_permissions(): void
    {
        $this->withoutVite();
        config()->set('pm-ai.enabled', true);
        $admin = $this->administrator([]);
        $member = User::factory()->create(['is_admin' => false, 'status' => 'active', 'email_verified_at' => now()]);
        $policy = \App\Domain\AI\Services\AiAllowancePolicy::class;
        $revision = $policy::revision($policy::current());
        $url = '/pmwayadmin/ai/allowances/plans';
        $payload = ['revision' => $revision, 'amounts' => ['free' => 8000, 'plus' => 10000, 'pro' => 20000]];
        $this->actingAs($member)->putJson($url, $payload)->assertForbidden();
        $this->actingAs($admin)->putJson($url, [...$payload, 'amounts' => [...$payload['amounts'], 'pro' => -1]])->assertUnprocessable();
        $this->putJson($url, $payload)->assertOk();
        $this->assertNull(DB::table('membership_module_access')->where('id', 1)->value('published'));
        $this->assertDatabaseCount('ai_credit_grants', 0);
        $this->putJson($url, $payload)->assertUnprocessable();
        $this->get('/pmwayadmin/module-access')->assertInertia(fn ($page) => $page->where('baseline.tokens.0', 8000)->where('baseline.tokens.1', 10000)->where('baseline.tokens.2', 20000));
        $this->get('/pmwayadmin/ai/usage-management')->assertInertia(fn ($page) => $page->where('allowanceSettings.amounts.free', 8000)->where('allowanceSettings.amounts.plus', 10000)->where('allowanceSettings.amounts.pro', 20000));
        $this->app->forgetScopedInstances();
        app(\App\Domain\AI\Services\AiMemberAllowance::class)->sync($member);
        app(\App\Domain\AI\Services\AiMemberAllowance::class)->sync($member);
        $this->assertSame(8000, app(\App\Domain\AI\Services\AiCreditService::class)->balance($member->id)['available']);
        $this->assertDatabaseCount('ai_credit_grants', 1);
        $revision = $policy::revision($policy::current());
        $this->putJson($url, ['revision' => $revision, 'amounts' => ['free' => 9000, 'plus' => 10000, 'pro' => 20000]])->assertOk();
        app(\App\Domain\AI\Services\AiMemberAllowance::class)->sync($member);
        $this->assertSame(8000, app(\App\Domain\AI\Services\AiCreditService::class)->balance($member->id)['available']);
        $this->assertDatabaseCount('ai_credit_grants', 1);
    }

    public function test_immediate_concurrency_is_effective_without_client_clock(): void
    {
        config(['pm-ai.hard_chat_concurrent' => 3]);
        $this->actingAs($this->administrator([]));
        $policy = \App\Domain\AI\Services\AiMemberConcurrency::class;
        $this->putJson('/pmwayadmin/ai/concurrency/plans', ['revision' => $policy::settings()['revision'],
            'limits' => ['free' => 1, 'plus' => 1, 'pro' => 2]])->assertOk();
        $this->assertTrue(DB::table('ai_chat_limit_policies')->where('plan_code', 'plus')
            ->where('feature_scope', $policy::SCOPE)->where('max_concurrent', 1)
            ->where('active_from_utc', '<=', now())->exists());
    }
}
