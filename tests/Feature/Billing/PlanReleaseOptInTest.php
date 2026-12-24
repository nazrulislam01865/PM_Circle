<?php

namespace Tests\Feature\Billing;

use App\Domain\Billing\Policies\FreeRelease;
use App\Domain\Billing\Queries\MemberFeatureAccess as Access;
use App\Domain\Billing\Queries\ModuleAccess;
use App\Models\User;
use App\Models\HomePageContent;
use App\Support\Admin\ModuleControl;
use App\Support\Admin\PageVisibility;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Str;
use Tests\TestCase;

final class PlanReleaseOptInTest extends TestCase
{
    use RefreshDatabase;

    private function publish(array $matrix): void
    {
        DB::table('membership_module_access')->where('id', 1)->update(['published'=>json_encode($matrix, JSON_THROW_ON_ERROR)]);
        app(ModuleAccess::class)->forget();
    }

    public function test_release_switches_require_publication_and_further_plan_permissions_without_granting_checkout(): void
    {
        config(['pmwaypoint.release_stage' => 'free']);
        $matrix = ModuleAccess::baseline();
        $matrix['exam_practice'][0] = [1];
        $matrix['exam_ai'][0] = true;
        $matrix['resume_ai'][0] = [0,1];
        $matrix['interview'][0] = [0,2];
        $matrix['interview_feedback'][0] = true;
        $matrix['course_access'][0] = [0,1,2];
        foreach (['release_pmp','release_resume_ai','release_interview_ai','release_course_starting_point'] as $key) unset($matrix[$key]);
        $this->publish($matrix);
        $this->assertFalse(Access::allowsExamSimulator('free'));
        $this->assertFalse(Access::allowsExamSimulator('plus'));
        $this->assertFalse(Access::resumeAi('free'));
        $this->assertTrue(Access::resumeAi('plus'));
        $this->assertNotEmpty(Access::interviewCounts('plus'));
        $this->assertTrue(Access::allowsCourse('free','pro')); // course tier access already works.
        $matrix['release_pmp'] = [true,false,true];
        $matrix['release_resume_ai'] = [true,false,false];
        $matrix['release_interview_ai'] = [true,false,false];
        $matrix['release_course_starting_point'] = [true,false,false];
        // An unpublished draft cannot unlock routes or permissions.
        DB::table('membership_module_access')->where('id',1)->update(['draft'=>json_encode($matrix, JSON_THROW_ON_ERROR)]);
        app(ModuleAccess::class)->forget();
        $this->assertFalse(Access::allowsExamSimulator('free'));
        $this->publish($matrix);
        $this->assertTrue(Access::allowsExamSimulator('free'));
        $this->assertFalse(Access::allowsExamSimulator('plus'));
        $this->assertTrue(Access::allowsExamSimulator('pro'));
        $this->assertTrue(Access::allowsAi('free','pmp_explain','plus'));
        $this->assertTrue(Access::allowsAi('free','resume_analyze','pro'));
        $this->assertSame([5,20], Access::interviewCounts('free'));
        $this->assertTrue(Access::allowsAi('free','interview_answer_review','plus'));
        $this->assertTrue(Access::allowsAi('free','course_starting_point','plus'));
        $this->assertNotNull(PageVisibility::blocked(FreeRelease::visibilityRules(),'/exams/pmp'));
        $this->assertNull(PageVisibility::blocked(FreeRelease::visibilityRules('free'),'/exams/pmp'));
        $this->assertNotNull(PageVisibility::blocked(FreeRelease::visibilityRules('plus'),'/exams/pmp'));
        $this->assertNotNull(PageVisibility::blocked(FreeRelease::visibilityRules('free'),'/pricing',['view'=>'checkout']));
        $this->assertTrue(Access::resumeAi('plus'));
        $matrix['exam_practice'][0]=[];
        $matrix['exam_mock'][0]=[];
        $matrix['resume_ai'][0]=[];
        $matrix['interview'][0]=[];
        $matrix['course_browse'][0]=false;
        $matrix['course_access'][0]=[];
        $this->publish($matrix);
        $this->assertFalse(Access::allowsExamSimulator('free'));
        $this->assertFalse(Access::allowsAi('free','pmp_explain','plus'));
        $this->assertFalse(Access::resumeAi('free'));
        $this->assertSame([],Access::interviewCounts('free'));
        $this->assertFalse(Access::allowsAi('free','course_starting_point','plus'));
        $this->assertFalse(Access::allowsCourse('free','pro'));
    }

    public function test_explicit_opt_in_member_route_and_direct_ai_are_revocable_and_guests_stay_closed(): void
    {
        $this->withoutVite();
        config(['pmwaypoint.release_stage'=>'free','pm-ai.enabled'=>true]);
        Http::fake();
        $matrix=ModuleAccess::baseline();
        $matrix['exam_practice'][0]=[1];
        $matrix['release_pmp'][0]=true;
        $this->publish($matrix);
        $this->get('/simulators')->assertStatus(503);
        $member=User::factory()->create(['onboarding_step'=>3]);
        $this->actingAs($member)->get('/simulators')->assertRedirect(route('exams.pmp.entry'));
        $this->get('/pricing?view=checkout')->assertStatus(503);
        $module = HomePageContent::query()->firstOrNew(['key'=>ModuleControl::KEY]);
        $module->forceFill(['content'=>['exams'=>['public'=>true,'members'=>false]], 'revision'=>1])->save();
        PageVisibility::clearCache();
        $this->get('/simulators')->assertStatus(503);
        $payload=['feature'=>'pmp_explain','subject'=>['attempt_id'=>1,'question_id'=>1], 'accepted_max_credits'=>1,'client_request_key'=>(string)Str::uuid()];
        $this->postJson('/ai/requests',$payload)->assertStatus(503)->assertJsonPath('code','FEATURE_DISABLED');
        $module->delete();
        $page = HomePageContent::query()->firstOrNew(['key'=>PageVisibility::KEY]);
        $page->forceFill(['content'=>['pmp'=>['enabled'=>false]], 'revision'=>1])->save();
        PageVisibility::clearCache();
        $this->getJson('/exams/pmp/start-options')->assertStatus(503);
        $this->postJson('/ai/requests',$payload)->assertStatus(503)->assertJsonPath('code','FEATURE_DISABLED');
        $page->delete();
        PageVisibility::clearCache();
        $matrix['release_pmp'][0]=false;
        $this->publish($matrix);
        $this->get('/simulators')->assertStatus(503);
        $this->getJson('/exams/pmp/start-options')->assertStatus(503);
        $this->postJson('/ai/requests',['feature'=>'pmp_explain','subject'=>['attempt_id'=>1,'question_id'=>1], 'accepted_max_credits'=>1,'client_request_key'=>(string)Str::uuid()])
            ->assertForbidden()->assertJsonPath('code','NOT_ENTITLED');
        Http::assertNothingSent();
        $this->assertDatabaseCount('ai_requests',0);
    }
}
