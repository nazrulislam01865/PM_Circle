<?php

namespace Tests\Feature\Billing;

use App\Domain\Billing\Policies\FreeRelease;
use App\Domain\Billing\Queries\CurrentMemberPlan;
use App\Domain\Billing\Queries\MemberFeatureAccess;
use App\Domain\Billing\Queries\ModuleAccess;
use App\Http\Middleware\EnforceModuleAccess;
use App\Models\Scenario;
use App\Models\User;
use Database\Seeders\PlanSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Str;
use Inertia\Testing\AssertableInertia as Assert;
use Symfony\Component\HttpKernel\Exception\HttpException;
use Tests\TestCase;

final class FreeReleasePolicyTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->withoutVite();
        Http::fake();
        config(['pmwaypoint.release_stage' => 'free', 'pm-ai.enabled' => true, 'newsletter.enabled' => true,
            'pm-ai.payment_free_refills' => true, 'pm-ai.purchases_enabled' => true,
            'payments.enabled' => true, 'payments.provider' => 'bkash',
            'pmwaypoint.temporary_paid_access_enabled' => true, 'pmwaypoint.self_service_complimentary_access_enabled' => true,
            'pmwaypoint.self_service_complimentary_switching_enabled' => true]);
    }

    private function member(int $step = 3): User
    {
        return User::factory()->create(['onboarding_step' => $step]);
    }

    public function test_stable_free_identity_new_signup_and_no_overwrites(): void
    {
        $this->seed(PlanSeeder::class);
        $id = DB::table('plans')->where('code', 'free')->sole()->id;
        $link = (require database_path('migrations/2026_12_24_000211_ensure_intrinsic_free_plan_catalog.php'));
        $admin = User::factory()->create(['is_admin' => true]);
        $paid = $this->member();
        $granted = $this->member();
        $price = DB::table('plan_prices')->join('plans', 'plans.id', '=', 'plan_prices.plan_id')
            ->where('plans.code', 'plus')->value('plan_prices.id');
        DB::table('subscriptions')->insert(['user_id' => $paid->id, 'plan_price_id' => $price, 'starts_at' => now()->subDay(), 'ends_at' => now()->addMonth(), 'status' => 'active']);
        DB::table('temporary_memberships')->insert(['user_id' => $granted->id, 'plan_code' => 'pro', 'months' => 1, 'starts_at' => now()->subDay(), 'ends_at' => now()->addMonth()]);
        $before = [DB::table('subscriptions')->get(), DB::table('temporary_memberships')->get()];
        $link->up();
        $new = $this->member(2);
        $this->actingAs($new)->post('/join/step/3', ['months' => 1, 'plan' => 'plus'])->assertSessionHasErrors('plan');
        $this->post('/join/step/3', ['months' => 1, 'plan' => 'free'])->assertSessionHasNoErrors()->assertRedirect(route('join.complete'));
        $this->post('/membership/temporary', ['months' => 1, 'plan' => 'pro'])->assertForbidden();
        $this->assertSame(3, $new->fresh()->onboarding_step);
        $this->assertSame('free', app(CurrentMemberPlan::class)->code($new));
        $this->assertSame('plus', app(CurrentMemberPlan::class)->code($paid));
        $this->assertSame('pro', app(CurrentMemberPlan::class)->code($granted));
        $this->assertTrue($admin->fresh()->is_admin);
        $this->assertSame($id, DB::table('plans')->where('code', 'free')->sole()->id);
        $this->assertEquals($before, [DB::table('subscriptions')->get(), DB::table('temporary_memberships')->get()]);
        $this->artisan('membership:audit-free')->assertSuccessful();
    }

    public function test_free_denies_generation_even_with_a_permissive_older_matrix_and_no_provider_cost(): void
    {
        $matrix = ModuleAccess::baseline();
        $matrix['resume_ai'][0] = [0, 1];
        $matrix['interview'][0] = [0, 1, 2];
        $matrix['interview_feedback'][0] = true;
        $matrix['exam_practice'][0] = [2];
        DB::table('membership_module_access')->where('id', 1)->update(['published'=>json_encode($matrix, JSON_THROW_ON_ERROR)]);
        app(ModuleAccess::class)->forget();
        $this->actingAs($member = $this->member());
        $subjects = ['resume_rewrite'=>[], 'resume_analyze'=>[],
            'interview_answer_review'=>['answer_id'=>1,'answer_revision'=>str_repeat('a',64)],
            'course_starting_point'=>['starting_point'=>['level'=>'all','topic'=>'all','goal'=>'Understand the fundamentals','weekly_hours'=>1,'access'=>'all']]];
        foreach ($subjects as $feature => $subject) {
            $this->postJson('/ai/requests', ['feature'=>$feature,'subject'=>$subject,'accepted_max_credits'=>1,'client_request_key'=>(string)Str::uuid()])
                ->assertForbidden()->assertJsonPath('code','NOT_ENTITLED');
        }
        $this->postJson('/ai/requests', ['feature'=>'unrecognized-test','accepted_max_credits'=>1,'client_request_key'=>(string)Str::uuid()])->assertUnprocessable();
        $this->postJson('/interview-preparation/start', [])->assertForbidden();
        $this->getJson('/exams/pmp/start-options')->assertStatus(503);
        $this->assertFalse(MemberFeatureAccess::resumeAi('free'));
        $this->assertSame([], MemberFeatureAccess::interviewCounts('free'));
        $this->assertFalse(ModuleAccess::enabled('free','unrecognized-test'));
        $this->assertDatabaseCount('ai_requests', 0);
        $this->assertDatabaseCount('pmp_exam_attempts', 0);
        $this->assertDatabaseCount('ai_credit_ledger', 0);
        Http::assertNothingSent();
    }

    public function test_missing_stage_or_unknown_module_fails_closed_even_for_a_guest(): void
    {
        config(['pmwaypoint.release_stage' => null]);
        $this->assertTrue(FreeRelease::active());
        config(['pmwaypoint.release_stage' => 'typo']);
        $this->assertTrue(FreeRelease::active());
        try {
            app(EnforceModuleAccess::class)->handle(Request::create('/'), fn () => response('unexpected'), 'unknown');
            $this->fail('Unknown module must never continue the middleware pipeline.');
        } catch (HttpException $e) {
            $this->assertSame(403, $e->getStatusCode());
        }
    }

    public function test_public_and_member_pricing_and_new_checkout_are_closed_before_billing(): void
    {
        $this->seed(PlanSeeder::class);
        $this->get('/pricing')->assertOk()->assertInertia(fn(Assert $p) => $p->has('plans',1)->where('plans.0.code','free'));
        $this->get('/pricing?view=checkout&plan=plus')->assertStatus(503);
        $this->get('/how-to-purchase')->assertStatus(503);
        $this->get('/exam-simulator/pmp/details')->assertStatus(503);
        $this->get('/community')->assertOk();
        $this->get('/dashboard')->assertRedirect(route('login'));
        $this->actingAs($this->member());
        $this->get('/membership?view=plans')->assertOk()->assertInertia(fn(Assert $p) => $p->has('plans',1)->where('temporaryAccessEnabled',false));
        $this->getJson('/billing/ai-packages')->assertOk()->assertJsonPath('enabled',false)->assertJsonPath('packages',[])->assertJsonPath('providers',[]);
        $key = (string)Str::uuid();
        $this->postJson('/billing/membership-checkout',['plan_price_id'=>1,'client_request_key'=>$key])->assertStatus(503);
        $this->postJson('/billing/ai-checkout',['package_id'=>1,'client_request_key'=>$key])->assertForbidden();
        $this->postJson('/billing/ai-refill',['package_id'=>1,'provider'=>'bkash','client_request_key'=>$key])->assertStatus(503);
        $this->assertDatabaseCount('payment_orders',0);
        $this->assertDatabaseCount('ai_credit_grants',0);
        Http::assertNothingSent();
    }

    public function test_free_participates_in_community_reads_public_news_and_submits_a_non_ai_challenge_answer(): void
    {
        $this->actingAs($member = $this->member());
        config(['pm-ai.post_check_enabled' => false]);
        $this->post('/posts', ['title'=>'Free QA post','body'=>'A local synthetic post.','topic'=>'Question','return_to'=>'community'])->assertRedirect()->assertSessionHasNoErrors();
        $this->assertDatabaseHas('posts',['author_id'=>$member->id,'title'=>'Free QA post']);
        DB::table('newsletter_issues')->insert(['mode'=>'manual','kind'=>'evergreen','status'=>'published','category'=>'Planning','entity_slug'=>'new-issue','title'=>'Free QA article','slug'=>'free-qa-article',
            'summary'=>'Test','meta_description'=>'Test','takeaways'=>'[]','body_markdown'=>'Test','sources'=>'[]','confidence'=>80,'hero_alt'=>'Test','hero_style'=>'minimal','cover_status'=>'fallback','published_at'=>now(),'created_at'=>now(),'updated_at'=>now()]);
        $this->get('/newsroom/free-qa-article')->assertOk()->assertInertia(fn(Assert $p)=>$p->where('issue.title','Free QA article'));
        $s = Scenario::create(['slug'=>'free-qa-challenge','title'=>'QA','summary'=>'Summary','situation'=>'Late delivery','known_facts'=>[],'topics'=>[],'focus'=>'Risk','status'=>'published','published_at'=>now()->subMinute(),'expires_at'=>now()->addHour()]);
        $this->post('/scenarios/'.$s->id.'/responses',['body'=>'Clarify the delivery dependency.'])->assertRedirect()->assertSessionHasNoErrors();
        $this->assertDatabaseHas('scenario_responses',['scenario_id'=>$s->id,'user_id'=>$member->id,'body'=>'Clarify the delivery dependency.']);
        $this->assertDatabaseCount('ai_requests',0);
        Http::assertNothingSent();
    }
}
