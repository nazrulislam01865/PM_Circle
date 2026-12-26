<?php

namespace Tests\Feature\Billing;

use App\Domain\Billing\Queries\CurrentMemberPlan;
use App\Domain\Billing\Queries\MembershipCatalog;
use App\Domain\Billing\Queries\MembershipDirectory;
use App\Models\Plan;
use App\Models\User;
use Database\Seeders\PlanSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

final class DynamicPlanTermTest extends TestCase
{
    use RefreshDatabase;

    public function test_grant_only_fourth_plan_can_be_scheduled_extended_and_recalled_with_its_history(): void
    {
        $this->withoutVite();
        $this->seed(PlanSeeder::class);
        $this->travelTo(Carbon::parse('2026-01-30T10:00:00Z'));
        config(['pmwaypoint.complimentary_access_suspended'=>false, 'pmwaypoint.admin_complimentary_grants_enabled'=>true,
            'pmwaypoint.membership_notifications_enabled'=>false]);
        $plan = Plan::create(['name'=>'Team','code'=>'team','active'=>false]);
        $admin = User::factory()->create(['is_admin'=>true]);
        $member = User::factory()->create(['onboarding_step'=>3]);
        $grantRoute = '/pmwayadmin/membership-validity/members/'.$member->id;
        $grant = ['action'=>'grant','plan'=>'team','months'=>1,'expected_revision'=>-1,
            'starts_at'=>'2026-01-31T16:00:00.000+06:00','reason'=>'One sponsored month'];
        $this->actingAs($admin)->put('/pmwayadmin/membership-validity/durations', ['plan'=>'team','months'=>1,'amount_minor'=>0,'active'=>true])->assertSessionHasNoErrors();
        $this->put($grantRoute, $grant)->assertSessionHasErrors('plan');
        $this->assertDatabaseMissing('temporary_memberships', ['user_id'=>$member->id]);
        $plan->forceFill(['first_published_at'=>now(),'active'=>true])->save();
        $this->put($grantRoute,[...$grant,'starts_at'=>'2026-01-10T00:00:00Z'])->assertSessionHasErrors('starts_at');
        $this->put($grantRoute,$grant)->assertSessionHasNoErrors();
        $resolver = app(CurrentMemberPlan::class);
        $this->assertSame('free',$resolver->code($member));
        $this->travelTo(Carbon::parse('2026-01-31T10:00:00Z'));
        $this->assertSame('team',$resolver->code($member));
        $this->assertSame('team',MembershipDirectory::members($member->id)->value('effective_plan'));
        $this->assertSame(1,app(MembershipDirectory::class)->overview()['plans']['team']);
        // A queued replacement on the single grant row must not erase the remaining service.
        $this->put($grantRoute,[...$grant,'expected_revision'=>1,'starts_at'=>'2026-03-01T00:00:00Z'])->assertSessionHasErrors('starts_at');
        $this->assertSame('team',$resolver->code($member));
        $extend = ['action'=>'adjust','months'=>1,'expected_revision'=>1,'extend'=>true,'restart'=>false,'reason'=>'Approved extension'];
        $this->put($grantRoute,$extend)->assertSessionHasNoErrors();
        $this->assertDatabaseHas('temporary_memberships',['user_id'=>$member->id,'plan_code'=>'team','ends_at'=>'2026-03-28 10:00:00']);
        $plan->forceFill(['active'=>false])->save();
        $this->assertSame('team',$resolver->code($member));
        $this->put($grantRoute,[...$extend,'expected_revision'=>2])->assertSessionHasErrors('plan');
        $this->put($grantRoute,['action'=>'revoke','expected_revision'=>2,'reason'=>'Grant concluded'])->assertSessionHasNoErrors();
        $this->assertSame('free',$resolver->code($member));
        $events = DB::table('membership_events')->where('user_id',$member->id)->orderBy('id')->get();
        $this->assertSame(['grant','extend','revoke'],$events->pluck('action')->all());
        $this->assertSame('team',json_decode($events->last()->before,true)['plan_code']);
        $this->assertSame('free',json_decode($events->last()->after,true)['plan_code']);
        $this->assertDatabaseCount('subscriptions',0);
        $this->assertTrue(app(MembershipCatalog::class)->recognizes('team'));
    }

    public function test_legacy_demo_routes_cannot_self_grant_a_new_commercial_plan(): void
    {
        $this->seed(PlanSeeder::class);
        config(['pmwaypoint.free_release'=>false, 'pmwaypoint.temporary_paid_access_enabled'=>true]);
        $plan = Plan::create(['name'=>'Team','code'=>'team','active'=>true,'signup_visible'=>true]);
        $plan->forceFill(['first_published_at'=>now()])->save();
        $plan->prices()->create(['months'=>1,'amount_minor'=>50000,'currency'=>'BDT','active'=>true,'version'=>1]);
        $user=User::factory()->create(['onboarding_step'=>3]);
        $this->actingAs($user)->post('/membership/temporary',['plan'=>'team','months'=>1])->assertSessionHasErrors('plan');
        $this->assertSame('free',app(CurrentMemberPlan::class)->code($user));
        $this->assertDatabaseMissing('temporary_memberships',['user_id'=>$user->id]);
        $user->update(['onboarding_step'=>2]);
        $this->post('/join/step/3',['plan'=>'team','months'=>1])->assertSessionHasErrors();
        $this->assertDatabaseMissing('temporary_memberships',['user_id'=>$user->id]);
        $this->assertSame(2,$user->fresh()->onboarding_step);
    }
}
