<?php

namespace Tests\Feature\AI;

use App\Domain\AI\Services\AiGateway;
use App\Domain\AI\Services\AiMemberPeriodLimits as Limits;
use App\Domain\AI\Support\AiFailure;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Str;
use Tests\TestCase;

final class MemberPeriodAllowanceTest extends TestCase
{
    use RefreshDatabase;
    private const PATH = '/pmwayadmin/ai/usage-management/request-allowances';

    private function admin(): User
    {
        return User::factory()->create(['is_admin'=>true,'status'=>'active','email_verified_at'=>now()]);
    }

    private function setRule(array $changes=[]): void
    {
        $this->putJson(self::PATH,$changes+['enabled'=>true,'feature'=>'all','period'=>'week','responses'=>2,'reason'=>'Fixture quota'])->assertOk();
    }

    private function usage(int $user,string $feature,string $status,string $created,int $output=0,int $ceiling=100): void
    {
        DB::table('ai_requests')->insert(['user_id'=>$user,'request_uuid'=>(string)Str::uuid(),'feature_code'=>$feature,'status'=>$status,
            'model'=>'fixture','payload_encrypted'=>'fixture', 'created_at'=>$created,'updated_at'=>$created,'output_tokens'=>$output,'max_output_tokens'=>$ceiling]);
    }

    private function rejected(callable $action): void
    {
        try { $action(); $this->fail('Expected configured limit to reject this new request.'); }
        catch(AiFailure $e){$this->assertSame('MEMBER_PERIOD_LIMIT_REACHED',$e->safeCode);$this->assertSame(429,$e->httpStatus);}
    }

    public function test_admin_saves_reads_replaces_and_removes_rules_and_directories_do_not_expose_staff(): void
    {
        $this->actingAs($this->admin()); $old=User::factory()->create(['created_at'=>now()->subDays(15)]); $new=User::factory()->create();
        $this->getJson('/pmwayadmin/ai/usage-management/member-directory?tab=new')->assertOk()->assertJsonCount(1,'members')->assertJsonPath('members.0.id',$new->id)->assertJsonMissingPath('members.0.password');
        $this->getJson('/pmwayadmin/ai/usage-management/member-directory?tab=all')->assertOk()->assertJsonCount(2,'members')->assertJsonFragment(['id'=>$old->id]);
        $this->setRule(); $this->setRule(['period'=>'month','responses'=>5]);$this->setRule(['user_id'=>$new->id,'responses'=>0]);
        $this->getJson(self::PATH)->assertOk()->assertJsonCount(2,'policies')->assertJsonPath('policies.0.responses',5);
        $this->getJson(self::PATH.'?user_id='.$new->id)->assertOk()->assertJsonPath('policies.0.responses',0);
        $this->setRule(['user_id'=>$new->id,'enabled'=>false]);
        $this->getJson(self::PATH.'?user_id='.$new->id)->assertOk()->assertJsonCount(0,'policies');
        $this->assertEquals(4,DB::table('ai_audit_events')->where('action','member.period_limits')->count());
        $this->actingAs($new)->getJson(self::PATH)->assertForbidden();
        $this->putJson(self::PATH,[])->assertForbidden();
    }

    public function test_calendar_boundary_pending_unknown_failed_and_individual_precedence(): void
    {
        $this->travelTo(Carbon::parse('2026-12-20 18:10:00','UTC')); // Monday 00:10 Dhaka.
        $this->actingAs($this->admin());$m=User::factory()->create();$other=User::factory()->create();
        $feature='daily_challenge_review';
        $this->setRule(['feature'=>$feature,'enabled'=>false]); // Test the global-only allowance separately from the default Daily Challenge rule.
        $this->setRule(['period'=>'week','responses'=>2,'output_tokens'=>300]);
        $this->usage($m->id,$feature,'completed','2026-12-20 17:59:59',275); // previous week.
        $this->usage($m->id,$feature,'completed','2026-12-20 18:00:00',120);
        $this->usage($m->id,$feature,'failed','2026-12-20 18:02:00',10);
        $this->assertFalse(Limits::admit($m->id,'free',$feature,170));
        $this->rejected(fn()=>Limits::admit($m->id,'free',$feature,171));
        $this->usage($m->id,$feature,'provider_status_unknown','2026-12-20 18:03:00',0,150);
        $this->rejected(fn()=>Limits::admit($m->id,'free',$feature,1));
        $this->assertFalse(Limits::admit($other->id,'free',$feature,250));
        $this->setRule(['user_id'=>$m->id,'responses'=>3,'output_tokens'=>400]);
        $this->assertFalse(Limits::admit($m->id,'free',$feature,120));
        $this->setRule(['feature'=>$feature,'responses'=>0]); // both global and feature must allow.
        $this->rejected(fn()=>Limits::admit($m->id,'free',$feature,5));
        $this->assertFalse(Limits::admit($other->id,'plus',$feature,5000));
        $this->assertSame('2026-11-30 18:00:00',Limits::window('month')[0]->toDateTimeString());
        $this->assertSame('2026-12-20 18:00:00',Limits::window('day')[0]->toDateTimeString());
    }

    public function test_pending_requests_reserve_all_provider_output_and_settled_rows_use_actuals(): void
    {
        $this->travelTo(Carbon::parse('2026-12-21 04:00:00', 'UTC'));
        $this->actingAs($this->admin()); $member = User::factory()->create();
        $feature = 'lesson_ai_assistant';
        $this->setRule(['feature'=>$feature, 'responses'=>20, 'output_tokens'=>2500]);
        $this->usage($member->id, $feature, 'provider_status_unknown', '2026-12-21 03:00:00', 0, 900);
        DB::table('ai_requests')->where('user_id', $member->id)->update(['member_period_output_hold'=>1924]);
        // Main answer ceiling alone would leave 1,600 tokens. The real hold leaves only 576.
        $this->assertFalse(Limits::admit($member->id, 'plus', $feature, 100, $room)); // no Free rule on Plus.
        $this->assertNull($room);
        $this->assertTrue(Limits::admit($member->id, 'free', $feature, 576, $room));
        $this->assertSame(576, $room['remaining']);
        $this->rejected(fn()=>Limits::assertOutputFits($room, 577));
        $this->rejected(fn()=>Limits::admit($member->id, 'free', $feature, 577));
        DB::table('ai_requests')->where('user_id', $member->id)->update(['status'=>'completed', 'output_tokens'=>400]);
        $this->assertTrue(Limits::admit($member->id, 'free', $feature, 2100, $room));
        $this->assertSame(2100, $room['remaining']);
    }

    public function test_module_caps_cover_sibling_features_and_respect_personal_all_and_exact_limits(): void
    {
        $this->travelTo(Carbon::parse('2026-12-21 04:00:00','UTC'));
        $this->actingAs($this->admin());
        $member = User::factory()->create();
        $other = User::factory()->create();
        $now = now()->toDateTimeString();

        $this->getJson(self::PATH)->assertOk()->assertJsonFragment(['group:pmp'])
            ->assertJsonFragment(['group:course'])->assertJsonFragment(['group:resume']);
        $this->setRule(['feature'=>'group:pmp','period'=>'day','responses'=>2,'output_tokens'=>300]);
        $this->usage($member->id,'pmp_explain','completed',$now,120);
        // Group alone does not replace the legacy exact-feature default cap.
        $this->assertFalse(Limits::admit($member->id,'free','pmp_followup',180,$room));
        $this->assertSame(180,$room['remaining']);
        $this->rejected(fn()=>Limits::admit($member->id,'free','pmp_followup',181));
        $this->usage($member->id,'pmp_followup','completed',$now,30);
        $this->rejected(fn()=>Limits::admit($member->id,'free','pmp_explain',1));
        $this->assertFalse(Limits::admit($member->id,'free','lesson_ai_assistant',100));
        $this->assertFalse(Limits::admit($other->id,'free','pmp_followup',100));

        // An individual module rule may replace the plan module limit, but
        // cannot bypass separate all-member and exact-feature policies.
        $this->setRule(['feature'=>'group:pmp','user_id'=>$member->id,'responses'=>3,'period'=>'day','output_tokens'=>400]);
        $this->assertFalse(Limits::admit($member->id,'free','pmp_followup',200));
        $this->setRule(['feature'=>'pmp_followup','responses'=>1,'period'=>'day']);
        $this->rejected(fn()=>Limits::admit($member->id,'free','pmp_followup',1));
        $this->setRule(['feature'=>'all','responses'=>2,'period'=>'day']);
        $this->rejected(fn()=>Limits::admit($member->id,'free','pmp_explain',1));
        $this->setRule(['feature'=>'all','enabled'=>false]);
        $this->assertFalse(Limits::admit($member->id,'free','pmp_explain',1));

        $this->setRule(['feature'=>'group:course','responses'=>2,'period'=>'day']);
        $this->usage($member->id,'ask_ai','completed',$now,30); // general chat is not course usage
        $this->usage($member->id,'course_starting_point','completed',$now,30);
        $this->assertFalse(Limits::admit($member->id,'free','lesson_ai_assistant',1));
        $this->usage($member->id,'ask_ai','completed',$now,30);
        DB::table('ai_requests')->where('id',DB::table('ai_requests')->where('user_id',$member->id)->max('id'))
            ->update(['subject_type'=>'lesson:historic-test']);
        $this->rejected(fn()=>Limits::admit($member->id,'free','lesson_ai_assistant',1));

        $this->setRule(['feature'=>'group:resume','responses'=>1,'period'=>'day']);
        $this->usage($member->id,'resume_extract','completed',$now,30);
        $this->rejected(fn()=>Limits::admit($member->id,'free','resume_analyze',1));
        $this->rejected(fn()=>Limits::admit($member->id,'free','resume_rewrite',1));
        $this->assertFalse(Limits::admit($member->id,'plus','resume_rewrite',1));
    }

    public function test_a_limit_or_credit_never_grants_free_member_a_paid_feature(): void
    {
        Http::preventStrayRequests();$this->actingAs($this->admin());$m=User::factory()->create();
        $this->setRule(['user_id'=>$m->id,'feature'=>'resume_rewrite','responses'=>100]);
        try { app(AiGateway::class)->submit($m,['feature'=>'resume_rewrite','client_request_key'=>(string)Str::uuid()]);$this->fail('Feature must remain gated.'); }
        catch(AiFailure $e){$this->assertSame('NOT_ENTITLED',$e->safeCode);}
        Http::assertNothingSent(); $this->assertDatabaseCount('ai_requests',0);
    }
}
