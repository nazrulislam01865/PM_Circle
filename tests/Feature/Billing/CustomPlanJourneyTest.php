<?php

namespace Tests\Feature\Billing;

use App\Domain\AI\Services\AiAllowancePolicy;
use App\Domain\AI\Services\AiMemberPeriodLimits;
use App\Domain\AI\Support\AiFailure;
use App\Domain\Billing\Payments\DTO\VerifiedPayment;
use App\Domain\Billing\Queries\CurrentMemberPlan;
use App\Domain\Billing\Queries\ModuleAccess;
use App\Models\Plan;
use App\Models\User;
use Database\Seeders\PlanSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Str;
use Tests\Support\FakeMerchantGateway;
use Tests\TestCase;

final class CustomPlanJourneyTest extends TestCase
{
    use RefreshDatabase;

    private const ADMIN = '/pmwayadmin/membership-validity';
    private const LIMITS = '/pmwayadmin/ai/usage-management/request-allowances';
    private User $admin;
    private User $member;
    private User $other;

    protected function setUp(): void
    {
        parent::setUp();
        Http::preventStrayRequests();
        $this->withoutVite();
        $this->travelTo(Carbon::parse('2026-01-31 10:00:00','UTC'));
        $this->seed(PlanSeeder::class);
        $this->admin = User::factory()->create(['is_admin'=>true,'status'=>'active','email_verified_at'=>now()]);
        $this->member = User::factory()->create(['onboarding_step'=>3]);
        $this->other = User::factory()->create(['onboarding_step'=>3]);
        config(['pmwaypoint.admin_complimentary_grants_enabled'=>true,'pmwaypoint.complimentary_access_suspended'=>false,
            'payments.enabled'=>false,'pmwaypoint.release_stage'=>'free']);
    }

    private function createPlan(): Plan
    {
        $this->actingAs($this->admin)
            ->post(self::ADMIN.'/plans',['code'=>'studio','name'=>'Studio','reason'=>'New plan for a team.'])
            ->assertRedirect()->assertSessionHasNoErrors();
        $p = Plan::where('code','studio')->sole();
        $this->assertFalse($p->active);
        $this->put(self::ADMIN.'/durations',['plan'=>'studio','months'=>1,'amount_minor'=>75000,'active'=>true])
            ->assertRedirect()->assertSessionHasNoErrors();
        $this->put(self::ADMIN.'/signup-plans/studio',['name'=>'Studio','signup_visible'=>true,'benefits'=>['Exam learning'],'signup_badge'=>null])
            ->assertRedirect()->assertSessionHasNoErrors();
        $this->changeState($p, 'publish');
        return $p->fresh();
    }

    private function changeState(Plan $p, string $action): void
    {
        $this->actingAs($this->admin)->post(self::ADMIN.'/plans/studio/state',['action'=>$action,
            'reviewed'=>true,'expected_revision'=>$p->fresh()->catalog_revision,'reason'=>'Reviewed plan configuration.'])
            ->assertRedirect()->assertSessionHasNoErrors();
    }

    private function grant(User $recipient, array $more=[]): void
    {
        $this->actingAs($this->admin)->put(self::ADMIN.'/members/'.$recipient->id,$more+['action'=>'grant','plan'=>'studio',
            'months'=>1,'expected_revision'=>-1,'reason'=>'Training allowance.'])->assertRedirect()->assertSessionHasNoErrors();
    }

    private function code(User $user): string { return app(CurrentMemberPlan::class)->code($user); }

    private function memberPage(User $user, string $code, bool $exam): void
    {
        $this->actingAs($user)->get('/membership?view=usage')->assertOk()->assertInertia(fn ($page) => $page
            ->component('billing/PlanUsage')->where('plan.code',$code)->where('access.examSimulator',$exam));
    }

    public function test_admin_created_feature_and_quota_reach_member_screen_and_server_only_during_the_requested_dates(): void
    {
        $p = $this->createPlan();
        // Cap + period are independent from the access matrix and may never open a disabled module.
        $this->putJson(self::LIMITS,['plan'=>'studio','feature'=>'group:pmp','enabled'=>true,'period'=>'day',
            'responses'=>1,'output_tokens'=>100,'reason'=>'One exam reply per day.'])->assertOk();
        $this->grant($this->member,['starts_at'=>now('UTC')->addDay()->toIso8601String()]);
        $this->assertSame('free',$this->code($this->member));
        $codes = ModuleAccess::editorCodes();
        $matrix = ModuleAccess::ordered(ModuleAccess::baseline(),$codes);
        $this->assertSame(['free','plus','pro','studio'],$codes);
        $matrix['release_pmp'][3] = true;
        $matrix['exam_browse'][3] = true;
        $matrix['exam_review'][3] = true;
        $matrix['exam_practice'][3] = [1];
        $matrix['exam_ai'][3] = true;
        $this->put('/pmwayadmin/module-access',['plan_codes'=>$codes,'allowance_revision'=>AiAllowancePolicy::revision(AiAllowancePolicy::current()),
            'revision'=>DB::table('membership_module_access')->value('revision'),'action'=>'publish','matrix'=>$matrix])
            ->assertRedirect()->assertSessionHasNoErrors();
        $this->actingAs($this->member)->get('/simulators')->assertStatus(503);
        $this->travel(1)->day();
        $this->memberPage($this->member,'studio',true);
        $this->get('/simulators')->assertRedirect(route('exams.pmp.entry'));
        $this->memberPage($this->other,'free',false);
        $this->get('/simulators')->assertStatus(503);
        $this->putJson(self::LIMITS,[])->assertForbidden();
        $this->putJson(self::ADMIN.'/members/'.$this->member->id,['action'=>'revoke','expected_revision'=>1,'reason'=>'Forbidden.'])
            ->assertForbidden();
        $room = null;
        AiMemberPeriodLimits::admit($this->member->id,$this->code($this->member),'pmp_explain',100,$room);
        $this->assertSame(100,$room['remaining']);
        // A settled reply (not an actual provider call) consumes the shared module allowance.
        DB::table('ai_requests')->insert(['user_id'=>$this->member->id,'request_uuid'=>(string) Str::uuid(),
            'feature_code'=>'pmp_explain','model'=>'fixture','status'=>'completed','payload_encrypted'=>'fixture',
            'output_tokens'=>12,'max_output_tokens'=>100,'created_at'=>now(),'updated_at'=>now()]);
        $this->actingAs($this->member)->get('/membership?view=usage')->assertOk()->assertInertia(fn ($page) => $page
            ->where('allowances.0.feature','group:pmp')->where('allowances.0.responses',1)
            ->where('allowances.0.used_responses',1)->where('allowances.0.used_output_tokens',12));
        try {
            AiMemberPeriodLimits::admit($this->member->id,$this->code($this->member),'pmp_followup',1);
            $this->fail('The second exam operation should have used the same cap.');
        } catch (AiFailure $e) {
            $this->assertSame('MEMBER_PERIOD_LIMIT_REACHED',$e->safeCode);
        }
        $this->changeState($p,'retire');
        $this->memberPage($this->member,'studio',true);
        $this->actingAs($this->admin)->put(self::ADMIN.'/members/'.$this->other->id,['action'=>'grant',
            'plan'=>'studio','months'=>1,'expected_revision'=>-1,'reason'=>'New assignment.'])->assertSessionHasErrors('plan');
        $ends = DB::table('temporary_memberships')->where('user_id',$this->member->id)->value('ends_at');
        $this->travelTo(Carbon::parse($ends,'UTC'));
        $this->memberPage($this->member,'free',false);
        $this->get('/simulators')->assertStatus(503);
        $this->assertDatabaseHas('temporary_memberships',['user_id'=>$this->member->id,'plan_code'=>'studio','ends_at'=>$ends]);
        $this->assertDatabaseCount('payment_orders',0);
        $this->assertDatabaseCount('ai_requests',1);
        Http::assertNothingSent();
    }

    public function test_catalog_price_member_upgrade_downgrade_and_renewal_preserve_prepaid_terms_and_keep_other_members_isolated(): void
    {
        $p = $this->createPlan();
        $price = $p->prices()->where('months',1)->firstOrFail();
        $gateway = new FakeMerchantGateway;
        $this->app->instance('payments.gateway.bkash',$gateway);
        $checkout = fn ($price) => $this->actingAs($this->member)->postJson(route('billing.membership.checkout'),
            ['plan_price_id'=>$price->id,'client_request_key'=>(string) Str::uuid()]);
        $checkout($price)->assertStatus(503);
        $this->assertSame(0,$gateway->starts);
        $this->assertDatabaseCount('payment_orders',0);
        config(['pmwaypoint.release_stage'=>'commercial','payments.enabled'=>true,'payments.provider'=>'bkash',
            'payments.redirect_hosts'=>['merchant-test.example']]);
        $receipt = function ($uuid, int $amount) use ($gateway): void {
            $gateway->receipt = new VerifiedPayment('bkash','event-'.$uuid,$uuid,'txn-'.$uuid,$amount,'BDT','paid');
            $this->app['auth']->forgetGuards();
            $this->postJson('/webhooks/payments/bkash',['event'=>'synthetic notification'])->assertOk();
        };
        $first = $checkout($price)->assertAccepted()->json('order_id');
        $this->assertSame('free',$this->code($this->member));
        $receipt($first,$price->amount_minor);
        $this->assertSame('studio',$this->code($this->member));
        // Different paid plan and renewal only start at the end of already prepaid time.
        $plus = Plan::where('code','plus')->sole()->prices()->where('months',1)->where('active',true)->firstOrFail();
        $second = $checkout($plus)->assertAccepted()->json('order_id');
        $receipt($second,$plus->amount_minor);
        $third = $checkout($plus)->assertAccepted()->json('order_id');
        $receipt($third,$plus->amount_minor);
        $receipt($third,$plus->amount_minor);
        $terms = DB::table('subscriptions')->where('user_id',$this->member->id)->orderBy('starts_at')->get();
        $this->assertCount(3,$terms);
        $this->assertSame($terms[0]->ends_at,$terms[1]->starts_at);
        $this->assertSame($terms[1]->ends_at,$terms[2]->starts_at);
        $this->assertSame('free',$this->code($this->other));
        $cancel = ['term_id'=>$terms[2]->id,'confirmed'=>true];
        $this->actingAs($this->other)->postJson(route('billing.membership.end-at-term'),$cancel)->assertConflict();
        $this->actingAs($this->member)->postJson(route('billing.membership.end-at-term'),$cancel)->assertOk();
        $this->travelTo(Carbon::parse($terms[1]->starts_at,'UTC'));
        $this->assertSame('plus',$this->code($this->member));
        $this->travelTo(Carbon::parse($terms[2]->ends_at,'UTC'));
        $this->assertSame('free',$this->code($this->member));
        $this->assertDatabaseCount('payment_events',3);
        $this->assertDatabaseCount('payment_orders',3);
        $this->assertDatabaseHas('subscriptions',['id'=>$terms[0]->id,'starts_at'=>$terms[0]->starts_at,'ends_at'=>$terms[0]->ends_at]);
        Http::assertNothingSent();
    }
}
