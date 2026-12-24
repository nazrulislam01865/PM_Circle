<?php

namespace Tests\Feature\Billing;

use App\Domain\Billing\Queries\ModuleAccess;
use App\Models\Plan;
use App\Models\User;
use App\Support\Admin\PublicPageContent;
use Database\Seeders\PlanSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Inertia\Testing\AssertableInertia as Assert;
use Tests\TestCase;

final class PublicComparisonFeatureVisibilityTest extends TestCase
{
    use RefreshDatabase;

    public function test_public_free_comparison_uses_published_rows_not_proposed_credit_or_simulator_claims(): void
    {
        $this->withoutVite();
        config(['pmwaypoint.release_stage' => 'free']);
        $this->seed(PlanSeeder::class);
        $matrix = ModuleAccess::baseline();
        $matrix['community'][0] = false;
        $matrix['lesson_ai'][0] = true;
        $matrix['resume_ai'][0] = [0, 1];
        $matrix['interview'][0] = [0, 1, 2];
        $matrix['interview_feedback'][0] = true;
        $matrix['tokens'][0] = 999999;
        DB::table('membership_module_access')->where('id', 1)->update(['published' => json_encode($matrix, JSON_THROW_ON_ERROR)]);
        app(ModuleAccess::class)->forget();
        PublicPageContent::clear('compare-plans');

        $this->get('/pricing')->assertOk()->assertInertia(fn (Assert $page) => $page
            ->component('public/Pricing')->has('plans', 1)->where('plans.0.code', 'free')
            ->where('content.community.rows', fn ($rows) => collect($rows)->firstWhere('label', 'Community feed')['free'] === 'Not Included')
            ->where('content.career.rows', fn ($rows) => collect($rows)->firstWhere('label', 'AI résumé assistant')['free'] === 'Not Included'
                && collect($rows)->firstWhere('label', 'AI interview setup & question playback')['free'] === 'Not Included'
                && collect($rows)->firstWhere('label', 'Voice dictation & interview feedback')['free'] === 'Not Included')
            ->where('content.learning.rows', fn ($rows) => collect($rows)->firstWhere('label', 'AI lesson assistant')['free'] === 'Subject to individual access and AI allowance')
            ->where('content.exams.rows', fn ($rows) => collect($rows)->firstWhere('label', 'PMP & Scrum practice')['free'] === 'Not Included')
            ->where('content.ai-support.rows', fn ($rows) => collect($rows)->firstWhere('label', 'AI allowance')['free'] === 'Set by the administrator'));
        $this->get('/pricing?view=checkout&plan=plus')->assertStatus(503);
    }

    public function test_admin_opt_in_changes_free_feature_comparison_without_enabling_checkout(): void
    {
        $this->withoutVite();
        config(['pmwaypoint.release_stage' => 'free']);
        $this->seed(PlanSeeder::class);
        $matrix = ModuleAccess::baseline();
        $matrix['release_resume_ai'][0] = true;
        $matrix['resume'][0] = true;
        $matrix['resume_ai'][0] = [0];
        $matrix['release_interview_ai'][0] = true;
        $matrix['interview'][0] = [0];
        $matrix['interview_feedback'][0] = true;
        $matrix['release_pmp'][0] = true;
        $matrix['exam_browse'][0] = true;
        $matrix['exam_review'][0] = true;
        $matrix['exam_practice'][0] = [0];
        DB::table('membership_module_access')->where('id', 1)->update(['published' => json_encode($matrix, JSON_THROW_ON_ERROR)]);
        app(ModuleAccess::class)->forget();
        PublicPageContent::clear('compare-plans');
        $this->get('/pricing')->assertOk()->assertInertia(fn (Assert $page) => $page
            ->has('plans', 1)
            ->where('content.career.rows', fn ($rows) => collect($rows)->firstWhere('label', 'AI résumé assistant')['free'] === 'Subject to configured access and AI allowance'
                && collect($rows)->firstWhere('label', 'AI interview setup & question playback')['free'] === 'Subject to configured access and AI allowance')
            ->where('content.exams.rows', fn ($rows) => collect($rows)->firstWhere('label', 'PMP & Scrum practice')['free'] === 'Sample sets'));
        $this->get('/pricing?view=checkout&plan=plus')->assertStatus(503);
    }

    public function test_published_paid_plan_previews_are_price_free_and_cannot_be_selected_at_signup(): void
    {
        $this->withoutVite();
        config(['pmwaypoint.release_stage' => 'free']);
        $this->seed(PlanSeeder::class);
        Plan::where('code', 'plus')->update(['name' => 'Preview membership', 'active' => true, 'signup_visible' => true]);
        Plan::where('code', 'pro')->update(['signup_visible' => false]);
        $this->get('/pricing')->assertOk()->assertInertia(fn (Assert $page) => $page
            ->has('plans', 1)->where('plans.0.code', 'free')->has('previewPlans', 1)
            ->where('previewPlans.0.name', 'Preview membership')->missing('previewPlans.0.prices'));
        $this->actingAs(User::factory()->create(['onboarding_step' => 2]));
        $this->get('/join/step/3')->assertOk()->assertInertia(fn (Assert $page) => $page
            ->has('plans', 1)->where('plans.0.code', 'free')->has('previewPlans', 1)
            ->where('previewPlans.0.code', 'plus')->missing('previewPlans.0.prices')->where('temporaryAccessEnabled', false));
        $this->post('/join/step/3', ['plan' => 'plus', 'months' => 1])->assertSessionHasErrors('plan');
        $this->assertDatabaseCount('temporary_memberships', 0);
        $this->assertDatabaseCount('payment_orders', 0);
    }
}
