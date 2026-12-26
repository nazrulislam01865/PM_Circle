<?php

namespace Tests\Feature\Billing;

use App\Domain\AI\Services\AiMemberPeriodLimits as Limits;
use App\Domain\Billing\Queries\CurrentMemberPlan;
use App\Http\Controllers\Onboarding\OnboardingController;
use App\Models\Plan;
use App\Models\User;
use Database\Seeders\PlanSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Inertia\Testing\AssertableInertia as Page;
use Tests\TestCase;

final class MemberPlanLifecycleExperienceTest extends TestCase
{
    use RefreshDatabase;

    public function test_catalog_uses_publication_and_immutable_positive_prices_without_exposing_drafts_or_grant_only_prices(): void
    {
        $this->seed(PlanSeeder::class);
        $paid = $this->plan('studio', true, 46000);
        $grant = $this->plan('invited', true, 0);
        $this->plan('unfinished', false, 11111);
        $this->plan('retired', true, 22222)->update(['active'=>false]);
        $service = app(OnboardingController::class);
        $catalog = collect($service->catalog())->keyBy('code');
        $this->assertSame('Studio name', $catalog['studio']['name']);
        $this->assertEquals($paid->prices()->value('id'), $catalog['studio']['prices'][0]['id']);
        $this->assertSame([], $catalog[$grant->code]['prices']);
        $this->assertFalse($catalog->has('unfinished')); $this->assertFalse($catalog->has('retired'));
        $this->assertFalse(collect($service->catalog(signup:true))->contains('code','studio'));
        config(['pmwaypoint.release_stage'=>'free']);
        $this->assertSame(['free'], array_column($service->catalog(),'code'));
        $previews = collect($service->previewCatalog())->keyBy('code');
        $this->assertArrayNotHasKey('prices', $previews['studio']);
        $this->assertFalse($previews->has('unfinished')); $this->assertFalse($previews->has('retired'));
    }

    public function test_usage_page_shows_named_current_term_until_exclusive_boundary_and_next_term_without_creating_an_order(): void
    {
        $this->withoutVite();
        $this->travelTo(Carbon::parse('2026-12-20 06:00:00','UTC'));
        $this->seed(PlanSeeder::class);
        $custom = $this->plan('studio', true, 69000);
        $member=User::factory()->create(['onboarding_step'=>3]);
        $other=User::factory()->create(['onboarding_step'=>3]);
        $price=$custom->prices()->value('id'); $end=now()->addDays(3);
        foreach ([[$member,now()->subDay(),$end],[$member,$end,$end->copy()->addMonth()],[$other,now(),now()->addYear()]] as [$who,$start,$finish]) {
            DB::table('subscriptions')->insert(['user_id'=>$who->id,'plan_price_id'=>$price,'status'=>'active','starts_at'=>$start,'ends_at'=>$finish]);
        }
        $view=route('membership.index',['view'=>'usage']);
        $this->actingAs($member)->get($view)->assertOk()->assertInertia(fn(Page $p) => $p->component('billing/PlanUsage')
            ->where('plan.name','Studio name')->where('plan.days_remaining',3)->where('plan.next_term.name','Studio name')
            ->where('plan.next_term.source','subscription')->where('planChanges.checkout_ready', false)->has('allowances')->etc());
        $this->travelTo($end->copy()->addMonth()); app(CurrentMemberPlan::class)->forget($member->id);
        $this->get($view)->assertInertia(fn(Page $p) => $p->where('plan.code','free')->where('plan.days_remaining', null)
            ->where('planChanges.cancel_term_id',null)->etc());
        $this->assertDatabaseCount('subscriptions',3); $this->assertDatabaseCount('payment_orders',0);
    }

    public function test_limits_summary_matches_admission_for_personal_group_holds_diagnostics_and_other_members_in_two_queries(): void
    {
        $this->travelTo(Carbon::parse('2026-12-21 06:00:00','UTC')); $member=User::factory()->create(); $other=User::factory()->create();
        foreach ([['plan:studio',2],['member:'.$member->id,4]] as [$scope,$count]) {
            DB::table('ai_member_period_limits')->insert(['audience'=>$scope,'feature'=>'group:course','period'=>'day','responses'=>$count,'output_tokens'=>300]);
        }
        foreach ([
            [$member,'ask_ai','completed','lesson:historic',50,0],[$member,'lesson_ai_assistant','pending',null,0,125],
            [$member,'lesson_ai_assistant','failed',null,5,0],[$member,'ask_ai','completed',null,70,0],
            [$member,'lesson_ai_assistant','completed','feature_connection_test',80,0],[$other,'lesson_ai_assistant','completed',null,90,0]
        ] as [$who,$feature,$status,$subject,$out,$held]) {
            DB::table('ai_requests')->insert(['user_id'=>$who->id,'request_uuid'=>(string)Str::uuid(),'model'=>'fixture','payload_encrypted'=>'fixture',
                'feature_code'=>$feature,'subject_type'=>$subject,'status'=>$status,'output_tokens'=>$out,'max_output_tokens'=>100,'member_period_output_hold'=>$held,'created_at'=>now(),'updated_at'=>now()]);
        }
        DB::connection()->enableQueryLog(); DB::connection()->flushQueryLog();
        $summary=Limits::summary($member->id,'studio'); $queries=count(DB::getQueryLog()); DB::connection()->disableQueryLog();
        $this->assertSame(2,$queries); $rule=collect($summary)->firstWhere('feature','group:course');
        $this->assertTrue($rule['personal']); $this->assertSame(4,$rule['responses']); $this->assertSame(2,$rule['used_responses']);
        $this->assertSame(180,$rule['used_output_tokens']);
        Limits::admit($member->id,'studio','lesson_ai_assistant',120,$room);
        $this->assertSame($rule['output_tokens']-$rule['used_output_tokens'],$room['remaining']);
        $this->assertSame($rule['resets_at'],$room['details']['resets_at']);
    }

    private function plan(string $code,bool $published,int $amount):Plan
    {
        $plan=Plan::create(['code'=>$code,'name'=>ucfirst($code).' name','active'=>true,'signup_visible'=>true,'benefits'=>['Course practice']]);
        if($published) DB::table('plans')->where('id',$plan->id)->update(['first_published_at'=>now()]);
        $plan->prices()->create(['months'=>1,'version'=>1,'active'=>true,'amount_minor'=>$amount,'currency'=>'BDT']);
        return $plan;
    }
}
