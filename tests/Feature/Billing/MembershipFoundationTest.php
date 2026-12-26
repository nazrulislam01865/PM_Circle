<?php

namespace Tests\Feature\Billing;

use App\Domain\Billing\Actions\SetTemporaryMembership;
use App\Domain\Billing\Queries\CurrentMemberPlan;
use App\Domain\Billing\Queries\MemberFeatureAccess;
use App\Domain\Billing\Queries\ModuleAccess;
use App\Models\AdminRole;
use App\Models\User;
use Database\Seeders\PlanSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

final class MembershipFoundationTest extends TestCase
{
    use RefreshDatabase;

    public function test_existing_grants_are_independent_of_new_signup_and_switching(): void
    {
        $this->withoutVite();
        config()->set([
            'pmwaypoint.temporary_paid_access_enabled' => false,
            'pmwaypoint.self_service_complimentary_access_enabled' => false,
            'pmwaypoint.self_service_complimentary_switching_enabled' => false,
            'pmwaypoint.admin_complimentary_grants_enabled' => false,
            'pmwaypoint.complimentary_access_suspended' => false,
        ]);
        $member = User::factory()->create(['onboarding_step' => 3]);
        DB::table('temporary_memberships')->insert([
            'user_id' => $member->id, 'plan_code' => 'pro', 'months' => 1,
            'starts_at' => now()->subDay(), 'ends_at' => now()->addDays(29),
            'created_at' => now(), 'updated_at' => now(),
        ]);
        $this->assertFalse(SetTemporaryMembership::enabled());
        $this->assertFalse(SetTemporaryMembership::switchingEnabled());
        $this->assertFalse(SetTemporaryMembership::adminGrantsEnabled());
        $this->assertSame('pro', app(CurrentMemberPlan::class)->code($member));
        $this->actingAs($member)->post('/membership/temporary', ['plan' => 'plus', 'months' => 1])->assertForbidden();
        $admin = User::factory()->create(['is_admin' => true]);
        $this->actingAs($admin)->put('/pmwayadmin/membership-validity/members/'.$member->id, ['months' => 2, 'restart' => true])->assertForbidden();
        config()->set('pmwaypoint.complimentary_access_suspended', true);
        $this->assertSame('free', app(CurrentMemberPlan::class)->code($member));
        config()->set('pmwaypoint.complimentary_access_suspended', false);
        $this->assertSame('pro', app(CurrentMemberPlan::class)->code($member));
    }

    public function test_switching_is_independent_and_uses_existing_catalog_validation(): void
    {
        $this->withoutVite();
        $this->seed(PlanSeeder::class);
        config()->set([
            'pmwaypoint.temporary_paid_access_enabled' => false,
            'pmwaypoint.self_service_complimentary_access_enabled' => false,
            'pmwaypoint.self_service_complimentary_switching_enabled' => true,
            'pmwaypoint.complimentary_access_suspended' => false,
        ]);
        $member = User::factory()->create(['onboarding_step' => 3]);
        $this->assertFalse(SetTemporaryMembership::enabled());
        $this->assertTrue(SetTemporaryMembership::switchingEnabled());
        $this->actingAs($member)->post('/membership/temporary', ['plan' => 'plus', 'months' => 1])->assertRedirect()->assertSessionHasNoErrors();
        $this->assertSame('plus', app(CurrentMemberPlan::class)->code($member));
        config()->set('pmwaypoint.complimentary_access_suspended', true);
        $this->post('/membership/temporary', ['plan' => 'pro', 'months' => 1])->assertForbidden();
    }

    public function test_delegated_membership_permissions_do_not_depend_on_ai_credit_permissions(): void
    {
        $this->withoutVite();
        $role = AdminRole::create(['name' => 'Membership reader', 'level' => 10, 'permissions' => ['membership.view', 'member_access.view']]);
        $admin = User::factory()->create(['is_admin' => true, 'admin_role_id' => $role->id]);
        $this->actingAs($admin)->get('/pmwayadmin/module-access')->assertOk();
        $this->get('/pmwayadmin/membership-validity')->assertOk();
        $this->putJson('/pmwayadmin/module-access', [])->assertForbidden();
        $this->putJson('/pmwayadmin/membership-validity/durations', [])->assertForbidden();
        $this->putJson('/pmwayadmin/membership-validity/members/1', [])->assertForbidden();
        $aiRole = AdminRole::create(['name' => 'AI-only administrator', 'level' => 10, 'permissions' => ['ai_credits.view', 'ai_credits.manage']]);
        $aiAdmin = User::factory()->create(['is_admin' => true, 'admin_role_id' => $aiRole->id]);
        $this->actingAs($aiAdmin)->getJson('/pmwayadmin/module-access')->assertForbidden();
        $this->putJson('/pmwayadmin/module-access', [])->assertForbidden();
    }

    public function test_mapped_ai_policy_keeps_existing_legacy_and_published_precedence(): void
    {
        $this->assertFalse(MemberFeatureAccess::allowsAi('free', 'lesson_ai_assistant', 'plus'));
        $matrix = ModuleAccess::baseline();
        $this->assertCount(45, $matrix);
        $matrix['lesson_ai'][0] = true;
        $matrix['lesson_ai'][2] = false;
        DB::table('membership_module_access')->where('id', 1)->update(['published' => json_encode($matrix, JSON_THROW_ON_ERROR)]);
        app(ModuleAccess::class)->forget();
        $this->assertTrue(MemberFeatureAccess::allowsAi('free', 'lesson_ai_assistant', 'plus'));
        $this->assertFalse(MemberFeatureAccess::allowsAi('pro', 'lesson_ai_assistant', 'plus'));
        // Free needs its specific release approval; a published matrix alone must not widen the old minimum.
        $this->assertFalse(MemberFeatureAccess::allowsAi('free', 'course_starting_point', 'plus'));
        $this->assertFalse(MemberFeatureAccess::allowsAi('pro', 'trend_draft', 'staff'));
    }
}
