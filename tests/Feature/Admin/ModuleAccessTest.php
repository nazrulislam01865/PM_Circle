<?php

namespace Tests\Feature\Admin;

use App\Domain\Billing\Queries\MemberFeatureAccess;
use App\Domain\Billing\Queries\ModuleAccess;
use App\Domain\Billing\Queries\ModuleAccessHistory;
use App\Domain\AI\Services\AiAllowancePolicy;
use App\Domain\AI\Services\AiMemberAllowance;
use App\Domain\AI\Services\AiCreditService;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Inertia\Testing\AssertableInertia as Assert;
use Tests\TestCase;

final class ModuleAccessTest extends TestCase
{
    use RefreshDatabase;

    public function test_legacy_policy_and_history_receive_default_deny_release_optins_without_losing_saved_values(): void
    {
        $this->withoutVite();
        $admin = User::factory()->create(['is_admin'=>true,'status'=>'active','email_verified_at'=>now(),'onboarding_step'=>3]);
        $legacy = ModuleAccess::baseline();
        $release = ['release_pmp', 'release_resume_ai', 'release_interview_ai', 'release_course_starting_point'];
        foreach ($release as $key) unset($legacy[$key]);
        $legacy['community'][0] = false;
        DB::table('membership_module_access')->where('id',1)->update([
            'published' => json_encode($legacy, JSON_THROW_ON_ERROR),
            'draft' => json_encode($legacy, JSON_THROW_ON_ERROR),
            'revision' => 1,
        ]);
        $history = ModuleAccessHistory::encode($legacy);
        $restored = ModuleAccessHistory::restore($history);
        foreach ($release as $key) {
            $this->assertSame([false, false, false], $restored[$key]);
        }
        $this->assertFalse($restored['community'][0]);
        $restored['release_pmp'][0] = true;
        $this->assertTrue(ModuleAccessHistory::restore(ModuleAccessHistory::encode($restored))['release_pmp'][0]);
        $history['release_pmp'] = [true];
        $this->assertNull(ModuleAccessHistory::restore($history));
        $this->actingAs($admin)->get('/pmwayadmin/module-access')->assertInertia(function (Assert $page) use ($release) {
            foreach ($release as $key) {
                foreach (['published', 'draft'] as $state) {
                    $page->where($state.'.'.$key, [false, false, false]);
                }
            }
            return $page->where('published.community.0', false)->where('draft.community.0', false);
        });
        // Opening old data is read-only.
        $this->assertArrayNotHasKey('release_pmp', json_decode(DB::table('membership_module_access')->where('id',1)->value('published'), true, 512, JSON_THROW_ON_ERROR));
    }

    public function test_custom_plan_matrix_round_trips_stable_codes_and_never_grants_a_draft_or_staff_feature(): void
    {
        $this->withoutVite();
        $admin = User::factory()->create(['is_admin'=>true,'status'=>'active','email_verified_at'=>now(),'onboarding_step'=>3]);
        foreach (['studio','alpha'] as $code) {
            DB::table('plans')->insert(['code'=>$code,'name'=>ucfirst($code),'active'=>true,'first_published_at'=>$code === 'alpha' ? null : now()]);
        }
        $codes = ModuleAccess::editorCodes();
        $this->assertSame(['free','plus','pro','alpha','studio'], $codes);
        $matrix = ModuleAccess::ordered(ModuleAccess::baseline(), $codes);
        $this->assertSame([false,false],array_slice($matrix['profile'],3));
        $matrix['profile'][3] = true;
        $matrix['general_ask_ai'][4] = $matrix['course_browse'][4] = $matrix['course_starting_ai'][4] = true;
        $matrix['course_access'][4] = [0,1];
        $form = ['action'=>'publish','matrix'=>$matrix,'revision'=>0,'allowance_revision'=>AiAllowancePolicy::revision(AiAllowancePolicy::current())];
        $this->actingAs($admin)->put('/pmwayadmin/module-access', ['plan_codes'=>array_reverse($codes)]+$form)->assertSessionHasErrors('matrix');
        $this->put('/pmwayadmin/module-access', ['plan_codes'=>$codes]+$form)->assertSessionHasNoErrors();
        $this->assertFalse(ModuleAccess::enabled('alpha','profile'));
        $this->assertTrue(MemberFeatureAccess::allowsCourse('studio','plus'));
        $this->assertFalse(MemberFeatureAccess::allowsCourse('studio','pro'));
        $this->assertTrue(MemberFeatureAccess::allowsAi('studio','ask_ai','plus'));
        $this->assertTrue(MemberFeatureAccess::allowsAi('studio','course_starting_point','plus'));
        $this->assertFalse(MemberFeatureAccess::allowsAi('studio','newsletter_write','plus'));
        $this->assertFalse(MemberFeatureAccess::allowsAi('studio','ask_ai','staff'));
        $this->assertFalse(MemberFeatureAccess::allowsAi('pro','ask_ai','studio'));
        $this->get('/pmwayadmin/module-access')->assertInertia(fn (Assert $page) => $page
            ->where('planCodes.4','studio')->where('published.general_ask_ai.4',true)->where('history.0.matrix.course_access.4',[0,1]));
        // Retiring a plan from sale does not change a still-valid member's published rights.
        DB::table('plans')->where('code','studio')->update(['active'=>false]);
        $this->assertTrue(ModuleAccess::enabled('studio','course_browse'));
        ModuleAccessHistory::clonePlanDraft('studio','alpha',$admin->id);
        $row = DB::table('membership_module_access')->where('id',1)->first();
        $this->assertTrue(json_decode($row->draft,true)['general_ask_ai']['alpha']);
        $this->assertFalse(json_decode($row->published,true)['general_ask_ai']['alpha']);
    }

    public function test_custom_draft_can_prepare_credits_and_concurrency_without_issuing_until_a_real_published_term(): void
    {
        config(['pm-ai.enabled'=>true]);
        $admin = User::factory()->create(['is_admin'=>true]);
        $member = User::factory()->create(['onboarding_step'=>3]);
        $id = DB::table('plans')->insertGetId(['code'=>'academy','name'=>'Academy','active'=>false]);
        $price = DB::table('plan_prices')->insertGetId(['plan_id'=>$id,'months'=>1,'amount_minor'=>9000,'currency'=>'BDT','version'=>1,'active'=>true]);
        DB::table('subscriptions')->insert(['user_id'=>$member->id,'plan_price_id'=>$price,'status'=>'active','starts_at'=>now()->subDay(),'ends_at'=>now()->addWeek()]);
        $this->app->forgetScopedInstances();
        $rows = AiAllowancePolicy::current();
        $amounts = AiAllowancePolicy::amounts($rows); $amounts['academy'] = 37;
        $allocation = AiAllowancePolicy::allocationOptions($rows);
        $allocation['academy'] = ['auto_issue'=>true,'include_complimentary'=>false];
        $concurrent = \App\Domain\AI\Services\AiMemberConcurrency::settings();
        $concurrent['limits']['academy'] = 0;
        $this->actingAs($admin)->putJson('/pmwayadmin/ai/plan-configuration', [
            'allowances'=>['amounts'=>$amounts,'allocation'=>$allocation,'revision'=>AiAllowancePolicy::revision($rows)],
            'concurrency'=>['revision'=>$concurrent['revision'],'limits'=>$concurrent['limits']],
        ])->assertOk();
        $grant = app(\App\Domain\AI\Services\AiSubscriptionGrantService::class);
        $this->assertSame(0, $grant->grantDueCycles($member->id));
        DB::table('plans')->where('id',$id)->update(['active'=>true,'first_published_at'=>now()]);
        $this->app->forgetScopedInstances();
        $this->assertSame(1, $grant->grantDueCycles($member->id));
        $this->assertSame(0, $grant->grantDueCycles($member->id));
        $this->assertSame(37, app(AiCreditService::class)->balance($member->id)['available']);
        $this->assertSame(0, \App\Domain\AI\Services\AiMemberConcurrency::limit($member->id,'academy'));
        $this->assertFalse(ModuleAccess::enabled('academy','daily'));
    }

    public function test_admin_only_and_draft_does_not_publish(): void
    {
        $this->withoutVite();
        $member = User::factory()->create(['is_admin'=>false,'status'=>'active','email_verified_at'=>now(),'onboarding_step'=>3]);
        $admin = User::factory()->create(['is_admin'=>true,'status'=>'active','email_verified_at'=>now(),'onboarding_step'=>3]);
        $matrix = ModuleAccess::baseline();
        $allowanceCount = DB::table('ai_plan_allowances')->count();
        $this->actingAs($member)->put('/pmwayadmin/module-access', ['allowance_revision'=>AiAllowancePolicy::revision(AiAllowancePolicy::current()),'revision'=>0,'action'=>'publish','matrix'=>$matrix])->assertForbidden();
        $this->actingAs($admin)->get('/pmwayadmin/module-access')->assertInertia(fn (Assert $page) => $page->component('admin/ModuleAccess')->has('definitions',45)->where('revision',0));
        $this->put('/pmwayadmin/module-access', ['allowance_revision'=>AiAllowancePolicy::revision(AiAllowancePolicy::current()),'revision'=>0,'action'=>'draft','matrix'=>$matrix])->assertRedirect()->assertSessionHasNoErrors();
        $this->assertNull(DB::table('membership_module_access')->where('id',1)->value('published'));
        $this->put('/pmwayadmin/module-access', ['allowance_revision'=>AiAllowancePolicy::revision(AiAllowancePolicy::current()),'revision'=>0,'action'=>'publish','matrix'=>$matrix])->assertSessionHasErrors('matrix');
        $invalid = $matrix; $invalid['tokens'][0] = -1;
        $this->put('/pmwayadmin/module-access', ['allowance_revision'=>AiAllowancePolicy::revision(AiAllowancePolicy::current()),'revision'=>1,'action'=>'publish','matrix'=>$invalid])->assertSessionHasErrors('matrix');
        $this->put('/pmwayadmin/module-access', ['allowance_revision'=>AiAllowancePolicy::revision(AiAllowancePolicy::current()),'revision'=>1,'action'=>'publish','matrix'=>$matrix])->assertRedirect()->assertSessionHasNoErrors();
        $this->assertDatabaseHas('membership_module_access',['id'=>1,'revision'=>2]);
        $this->assertSame($allowanceCount, DB::table('ai_plan_allowances')->count());
        $this->app->forgetScopedInstances();
        $this->assertTrue(ModuleAccess::refill(['code'=>'free','source'=>'none']));
        $this->assertFalse(MemberFeatureAccess::allowsCourse('free','plus'));
        $this->assertSame([5,10],MemberFeatureAccess::interviewCounts('plus'));
        $this->assertTrue(MemberFeatureAccess::resumeAi('pro',true));
        $this->assertFalse(MemberFeatureAccess::resumeAi('free'));
    }
    public function test_direct_save_rejects_stale_revision_and_applies_permissions(): void
    {
        $this->withoutVite();
        $member = User::factory()->create(['is_admin'=>false,'status'=>'active','email_verified_at'=>now(),'onboarding_step'=>3]);
        $admin = User::factory()->create(['is_admin'=>true,'status'=>'active','email_verified_at'=>now(),'onboarding_step'=>3]);
        $matrix = ModuleAccess::baseline();
        $matrix['community'][0] = false;
        $matrix['resume'][0] = false;
        $matrix['resume_ai'][0] = [0, 1];
        $matrix['exam_browse'][0] = false;
        $matrix['exam_practice'][0] = [1];
        $matrix['exam_analytics'][1] = [1];
        $matrix['interview'][0] = [0];
        $this->actingAs($admin)->put('/pmwayadmin/module-access', ['allowance_revision'=>AiAllowancePolicy::revision(AiAllowancePolicy::current()),'revision'=>0,'action'=>'publish','matrix'=>$matrix])->assertRedirect()->assertSessionHasNoErrors();
        $this->put('/pmwayadmin/module-access', ['allowance_revision'=>AiAllowancePolicy::revision(AiAllowancePolicy::current()),'revision'=>0,'action'=>'publish','matrix'=>ModuleAccess::baseline()])->assertSessionHasErrors('matrix');
        $this->app->forgetScopedInstances();
        $this->assertFalse(MemberFeatureAccess::resumeAi('free'));
        $this->assertFalse(MemberFeatureAccess::allowsExamSimulator('free'));
        $this->assertSame([1], MemberFeatureAccess::examAnalytics('plus'));
        $this->assertSame([5], MemberFeatureAccess::interviewCounts('free'));
        $this->actingAs($member)->get('/community/feed-page')->assertForbidden();
        $this->get('/dashboard/resume-assistant')->assertForbidden();
        $this->get('/settings/profile/resume/export?format=pdf')->assertForbidden();
    }
    public function test_allowances_are_shared_and_stale_matrix_cannot_overwrite_ai_management(): void
    {
        $this->withoutVite();
        $admin = User::factory()->create(['is_admin'=>true,'status'=>'active','email_verified_at'=>now(),'onboarding_step'=>3]);
        $member = User::factory()->create(['is_admin'=>false,'status'=>'active','email_verified_at'=>now(),'onboarding_step'=>3]);
        config()->set('pm-ai.enabled', true);
        $matrix = ModuleAccess::baseline();
        $this->actingAs($admin)->get('/pmwayadmin/module-access')->assertInertia(fn (Assert $page) => $page->where('baseline.tokens.0', AiAllowancePolicy::freeAmount(AiAllowancePolicy::current())));
        $this->putJson('/pmwayadmin/ai/allowances/plans', ['revision'=>AiAllowancePolicy::revision(AiAllowancePolicy::current()), 'amounts'=>['free'=>8000,'plus'=>25000,'pro'=>75000]])->assertOk();
        $this->put('/pmwayadmin/module-access', [
            'revision'=>0, 'allowance_revision'=>AiAllowancePolicy::revision(AiAllowancePolicy::current()),
            'action'=>'publish', 'matrix'=>$matrix,
        ])->assertRedirect()->assertSessionHasNoErrors();
        $this->app->forgetScopedInstances();
        app(AiMemberAllowance::class)->sync($member);
        app(AiMemberAllowance::class)->sync($member);
        $this->assertSame(8000, app(AiCreditService::class)->balance($member->id)['available']);
        $this->assertDatabaseCount('ai_credit_grants', 1);
        $oldRevision = AiAllowancePolicy::revision(AiAllowancePolicy::current());
        $this->postJson('/pmwayadmin/ai/allowances', ['plan_code'=>'plus','monthly_credits'=>32000,
            'auto_issue'=>true, 'include_complimentary'=>true, 'reason'=>'Test central allowance'])->assertCreated();
        $this->get('/pmwayadmin/module-access')->assertInertia(fn (Assert $page) => $page
            ->where('published.tokens.1', 32000)->where('baseline.tokens.1', 32000));
        $this->put('/pmwayadmin/module-access', ['revision'=>1,'allowance_revision'=>$oldRevision,'action'=>'publish','matrix'=>$matrix])
            ->assertSessionHasErrors('matrix');
        $this->assertSame(32000, (int) AiAllowancePolicy::currentPaid()->get('plus')->monthly_credits);
        $matrix['tokens'] = [9000, 35000, 75000];
        $this->put('/pmwayadmin/module-access', ['revision'=>1,'allowance_revision'=>AiAllowancePolicy::revision(AiAllowancePolicy::current()),'action'=>'publish','matrix'=>$matrix])
            ->assertRedirect()->assertSessionHasNoErrors();
        $this->assertSame(32000, (int) AiAllowancePolicy::currentPaid()->get('plus')->monthly_credits);
        $this->get('/pmwayadmin/module-access')->assertInertia(fn (Assert $page) => $page->where('published.tokens.0', 8000)->where('published.tokens.1', 32000));
        $this->putJson('/pmwayadmin/ai/allowances/plans', ['revision'=>AiAllowancePolicy::revision(AiAllowancePolicy::current()), 'amounts'=>['free'=>9000,'plus'=>35000,'pro'=>75000]])->assertOk();
        $this->app->forgetScopedInstances();
        app(AiMemberAllowance::class)->sync($member);
        $this->assertSame(8000, app(AiCreditService::class)->balance($member->id)['available']);
        $newMember = User::factory()->create(['is_admin'=>false,'status'=>'active','email_verified_at'=>now(),'onboarding_step'=>3]);
        app(AiMemberAllowance::class)->sync($newMember);
        $this->assertSame(9000, app(AiCreditService::class)->balance($newMember->id)['available']);
    }
}
