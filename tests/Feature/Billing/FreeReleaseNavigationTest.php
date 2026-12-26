<?php

namespace Tests\Feature\Billing;

use App\Domain\Billing\Queries\CurrentMemberPlan;
use App\Models\User;
use Database\Seeders\PlanSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Inertia\Testing\AssertableInertia as Assert;
use Tests\TestCase;

final class FreeReleaseNavigationTest extends TestCase
{
    use RefreshDatabase;

    public function test_only_guest_and_free_discovery_of_unfinished_ai_is_hidden(): void
    {
        $this->withoutVite();
        config(['pmwaypoint.release_stage'=>'free','newsletter.enabled'=>true]);
        $this->seed(PlanSeeder::class);
        $previewRule = fn (Assert $page) => $page->where('pageVisibility', fn ($rules) =>
            collect($rules)->contains(fn ($rule) => $rule['key'] === 'free-release:ai-preview'
                && in_array('/ai-resume-assistant', $rule['paths'])
                && in_array('/interview-preparation', $rule['paths'])
                && !in_array('/dashboard/resume-assistant', $rule['paths'])));
        $this->get('/')->assertOk()->assertInertia($previewRule);
        $this->get('/ai-resume-assistant')->assertStatus(503);
        foreach (['/simulators/project', '/simulators/business-analysis', '/simulators/capm', '/simulators/pmi-acp'] as $preview) {
            $this->get($preview)->assertStatus(503);
        }
        $this->get('/simulators/scrum')->assertOk();

        $free = User::factory()->create(['onboarding_step'=>3]);
        $this->actingAs($free)->get('/community')->assertOk()->assertInertia($previewRule);
        $this->get('/interview-preparation')->assertStatus(503);
        $this->get('/ai-resume-assistant')->assertStatus(503);
        foreach (['/simulators/project', '/simulators/business-analysis', '/simulators/capm', '/simulators/pmi-acp'] as $preview) {
            $this->get($preview)->assertStatus(503);
        }
        $this->get('/simulators/scrum')->assertRedirect(route('exams.scrum.index'));

        $this->get('/settings/profile')->assertOk();
        $this->get('/dashboard/resume-assistant')->assertOk();

        $paid = User::factory()->create(['onboarding_step'=>3]);
        $price = DB::table('plan_prices')->join('plans','plans.id','=','plan_prices.plan_id')
            ->where('plans.code','plus')->where('plan_prices.months',1)->value('plan_prices.id');
        DB::table('subscriptions')->insert(['user_id'=>$paid->id,'plan_price_id'=>$price,
            'starts_at'=>now()->subDay(),'ends_at'=>now()->addMonth(),'status'=>'active']);
        $this->assertSame('plus', app(CurrentMemberPlan::class)->code($paid));
        $this->actingAs($paid)->get('/community')->assertOk()->assertInertia(fn (Assert $page) =>
            $page->where('pageVisibility',fn($rules) => !collect($rules)->contains(fn($rule)=>$rule['key']==='free-release:ai-preview')));
        $this->get('/ai-resume-assistant')->assertOk();
        $this->get('/interview-preparation')->assertOk();
        foreach (['/simulators/project', '/simulators/business-analysis', '/simulators/capm', '/simulators/pmi-acp', '/dashboard/features/simulations'] as $preview) {
            $this->get($preview)->assertStatus(503);
        }
        $this->get('/simulators/scrum')->assertRedirect(route('exams.scrum.index'));
        $this->get('/exams/scrum')->assertOk();
        $staff = User::factory()->create(['is_admin'=>true,'onboarding_step'=>3]);
        $this->actingAs($staff)->get('/pmwayadmin/footer')->assertOk();
    }
}
