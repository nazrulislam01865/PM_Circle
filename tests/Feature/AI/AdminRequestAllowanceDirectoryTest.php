<?php

namespace Tests\Feature\AI;

use App\Models\AdminRole;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

final class AdminRequestAllowanceDirectoryTest extends TestCase
{
    use RefreshDatabase;

    private const PAGE = '/pmwayadmin/ai/usage-management';
    private const LIMITS = self::PAGE.'/request-allowances';
    private const LIST = self::PAGE.'/member-directory';

    private function staff(array $permissions): User
    {
        $role = AdminRole::create(['name' => fake()->uuid(), 'level' => 10, 'permissions' => $permissions]);
        return User::factory()->create(['is_admin' => true, 'admin_role_id' => $role->id, 'status' => 'active', 'email_verified_at' => now()]);
    }

    private function policy(array $extra = []): array
    {
        return $extra + ['feature' => 'all', 'period' => 'week', 'responses' => 3, 'output_tokens' => 1000, 'enabled' => true, 'reason' => 'QA test'];
    }

    public function test_new_control_deep_link_and_separate_plan_member_and_credit_rights(): void
    {
        $this->withoutVite();
        $member = User::factory()->create();
        $planAdmin = $this->staff(['ai_usage.view', 'ai_usage.manage']);
        $this->actingAs($planAdmin)->get(self::PAGE.'?tab=requests')->assertOk()->assertInertia(fn ($page) => $page
            ->where('initialTab', 'requests')->where('capabilities.plan_periods', true)
            ->where('capabilities.member_periods', false)->where('capabilities.member_credits', false));
        $this->putJson(self::LIMITS, $this->policy())->assertOk();
        $this->getJson(self::LIMITS)->assertOk();
        $this->getJson(self::LIST.'?tab=all')->assertForbidden();
        $this->getJson(self::LIMITS.'?user_id='.$member->id)->assertForbidden();
        $this->putJson(self::LIMITS, $this->policy(['user_id' => $member->id]))->assertForbidden();

        $operator = $this->staff(['ai_usage.view', 'ai_usage.assign']);
        $this->actingAs($operator)->getJson(self::LIMITS)->assertForbidden();
        $this->putJson(self::LIMITS, $this->policy())->assertForbidden();
        $this->putJson(self::LIMITS, $this->policy(['user_id' => $member->id]))->assertOk();
        $this->getJson(self::LIMITS.'?user_id='.$member->id)->assertOk();
        $this->getJson(self::PAGE.'/members/'.$member->id)->assertOk()->assertJsonPath('wallet', null)->assertJsonCount(0, 'grants');
        $this->getJson(self::LIMITS.'?user_id='.$planAdmin->id)->assertNotFound();
        $this->putJson(self::LIMITS, $this->policy(['user_id' => $planAdmin->id]))->assertNotFound();

        $creditAdmin = $this->staff(['ai_usage.view', 'ai_credits.view', 'ai_credits.assign']);
        $this->actingAs($creditAdmin)->getJson(self::LIST.'?tab=all')->assertOk()->assertJsonCount(1, 'members');
        $this->putJson(self::LIMITS, $this->policy(['user_id' => $member->id]))->assertForbidden();
        $viewer = $this->staff(['ai_usage.view']);
        $this->actingAs($viewer)->getJson(self::LIST.'?tab=all')->assertForbidden();
        $this->getJson(self::PAGE.'/members?q=any')->assertForbidden();
        $this->getJson(self::PAGE.'/members/'.$member->id)->assertForbidden();
        $this->assertSame(2, DB::table('ai_audit_events')->where('action','member.period_limits')->count());
    }

    public function test_search_pages_and_rolling_seven_day_window(): void
    {
        $operator = $this->staff(['ai_usage.view', 'ai_usage.assign']);
        $old = User::factory()->create(['name' => 'Older Learner', 'created_at' => now()->subDays(8)]);
        $recent = User::factory()->create(['name' => 'Nora %_ Literal', 'email' => 'nora-search@example.test']);
        User::factory()->count(15)->create();
        $this->actingAs($operator)->getJson(self::LIST.'?tab=new&page=1')->assertOk()->assertJsonCount(15, 'members')
            ->assertJsonPath('has_more', true)->assertJsonMissing(['id' => $old->id])->assertJsonMissing(['id' => $operator->id]);
        $this->getJson(self::LIST.'?tab=new&page=2')->assertOk()->assertJsonCount(1, 'members')->assertJsonPath('has_more', false);
        foreach (['NORA-SEARCH', '%25_', (string) $recent->id] as $q) {
            $resp = $this->getJson(self::LIST.'?tab=new&q='.$q)->assertOk();
            $this->assertContains($recent->id, collect($resp->json('members'))->pluck('id')->all());
            $resp->assertJsonCount(1, 'members');
        }
        $this->getJson(self::LIST.'?tab=all&q=Older')->assertOk()->assertJsonPath('members.0.id', $old->id);
        $this->getJson(self::LIST.'?tab=new&q=Older')->assertOk()->assertJsonCount(0, 'members');
    }
}
