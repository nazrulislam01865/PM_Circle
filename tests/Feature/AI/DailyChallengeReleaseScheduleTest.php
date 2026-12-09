<?php

namespace Tests\Feature\AI;

use App\Domain\DailyChallenge\Services\WorkspaceRules;
use App\Models\User;
use Database\Seeders\DailyChallengeAiSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Crypt;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Inertia\Testing\AssertableInertia as Assert;
use Tests\TestCase;

final class DailyChallengeReleaseScheduleTest extends TestCase
{
    use RefreshDatabase;

    private const BASE = '/admin/ai/daily-challenge/workspace';

    protected function setUp(): void
    {
        parent::setUp();
        $this->travelTo(Carbon::parse('2026-12-08 10:00:00', 'Asia/Dhaka'));
        $this->seed(DailyChallengeAiSeeder::class);
        $this->actingAs(User::factory()->create(['is_admin'=>true,'status'=>'active','email_verified_at'=>now()]));
        $this->withoutVite();
        config()->set('pm-ai.enabled', true);
        config()->set('pm-ai.editorial_enabled', true);
        config()->set('pm-ai.daily_cover_enabled', false);
        DB::table('daily_challenge_settings')->where('id',1)->update(['enabled'=>true,'auto_publish'=>false,'frequency'=>'daily','generate_time'=>'07:00','publish_time'=>'08:00','expiry_hours'=>24,'workspace_rules'=>json_encode(['cover_enabled'=>false,'cooldown'=>7,'keywords'=>'Hybrid'])]);
    }

    private function draft(string $topic = 'Supplier management', string $status = 'approved'): int
    {
        $content = ['title'=>'Supplier delays','summary'=>'Compare options.','situation'=>'A supplier faces a delay.',
            'learner_prompt'=>'What would you do?','known_facts'=>['A deadline exists','Negotiation is possible'],
            'topics'=>['Planning','Risk'],'difficulty'=>'Intermediate','focus'=>$topic,
            'rubric_criteria'=>[['key'=>'risk','description'=>'Assess the risk','max_points'=>5],['key'=>'action','description'=>'Choose an action','max_points'=>5]]];
        return DB::table('ai_editorial_drafts')->insertGetId(['feature'=>'scenario_generate','slot_key'=>'daily-test:'.Str::uuid(),
            'status'=>$status,'reviewed_by'=>$status==='approved'?auth()->id():null,'payload_encrypted'=>Crypt::encryptString(json_encode($content)),
            'publication_at'=>null,'created_at'=>now(),'updated_at'=>now()]);
    }

    public function test_approved_test_releases_same_draft_and_published_tab_is_separate(): void
    {
        $id = $this->draft();
        $this->get(self::BASE.'?list=drafts')->assertInertia(fn (Assert $page) => $page->where('challengeList','drafts')->has('drafts.data',1)->where('published',null));
        $this->post(self::BASE.'/drafts/'.$id.'/assign',['date'=>'2026-12-08','publish_now'=>true])->assertSessionHasNoErrors();
        $this->assertDatabaseHas('ai_editorial_drafts',['id'=>$id,'status'=>'published','slot_key'=>'daily-scenario:2026-12-08']);
        $this->assertDatabaseHas('scenarios',['daily_slot'=>'2026-12-08','status'=>'published']);
        $this->assertDatabaseCount('ai_editorial_drafts',1);
        $this->post(self::BASE.'/drafts/'.$id.'/assign',['date'=>'2026-12-08','publish_now'=>true])->assertSessionHasErrors('date');
        $this->assertDatabaseCount('scenarios',1);
        $this->get(self::BASE.'?list=published')->assertInertia(fn (Assert $page) => $page->where('challengeList','published')->where('drafts',null)->has('published.data',1));
    }

    public function test_release_blocks_unapproved_duplicate_slot_and_cooling_topic(): void
    {
        $pending = $this->draft('Team leadership','pending_review');
        $this->post(self::BASE.'/drafts/'.$pending.'/assign',['date'=>'2026-12-09'])->assertSessionHasErrors('date');
        $id = $this->draft();
        $this->post(self::BASE.'/drafts/'.$id.'/assign',['date'=>'2026-12-09'])->assertSessionHasNoErrors();
        $other = $this->draft('Resource planning');
        $this->post(self::BASE.'/drafts/'.$other.'/assign',['date'=>'2026-12-09'])->assertSessionHasErrors('date');
        $duplicate = $this->draft();
        $this->post(self::BASE.'/drafts/'.$duplicate.'/assign',['date'=>'2026-12-10'])->assertSessionHasErrors('date');
        $this->assertDatabaseCount('scenarios',0);
    }

    public function test_weekly_master_data_and_schedule_restrict_release_day(): void
    {
        $this->get(self::BASE.'?section=setup&tab=schedule')->assertInertia(fn (Assert $page) => $page->has('frequencyOptions',3)->has('weekdayOptions',7));
        $data = ['tab'=>'schedule','enabled'=>false,'auto_publish'=>false,'frequency'=>'weekly','generate_time'=>'07:00','publish_time'=>'08:00','expiry_hours'=>24];
        $this->put(self::BASE.'/settings',$data)->assertSessionHasErrors('weekly_day');
        $this->put(self::BASE.'/settings',$data+['weekly_day'=>'5'])->assertSessionHasNoErrors();
        $settings = DB::table('daily_challenge_settings')->find(1);
        $this->assertSame('weekly',$settings->frequency);
        $this->assertSame('5',WorkspaceRules::get($settings)['weekly_day']);
        $this->assertFalse(WorkspaceRules::eligibleDay($settings,'2026-12-10'));
        $this->assertTrue(WorkspaceRules::eligibleDay($settings,'2026-12-11'));
        $id = $this->draft();
        $this->post(self::BASE.'/drafts/'.$id.'/assign',['date'=>'2026-12-10'])->assertSessionHasErrors('date');
        $this->post(self::BASE.'/drafts/'.$id.'/assign',['date'=>'2026-12-11'])->assertSessionHasNoErrors();
        $this->assertDatabaseHas('ai_editorial_drafts',['id'=>$id,'slot_key'=>'daily-scenario:2026-12-11']);
    }

    public function test_publication_clock_uses_utc_slot_time_and_does_not_publish_on_read(): void
    {
        $id = $this->draft();
        $this->post(self::BASE.'/drafts/'.$id.'/assign',['date'=>'2026-12-09'])->assertSessionHasNoErrors();
        $this->get(self::BASE.'?list=drafts')->assertInertia(fn (Assert $page) => $page
            ->where('drafts.data.0.id',$id)
            ->where('drafts.data.0.publication_at','2026-12-09T02:00:00+00:00')
            ->where('drafts.data.0.publication_block',null)
            ->has('drafts.data.0.publication_expires_at'));
        $this->travelTo(Carbon::parse('2026-12-09 08:00:01','Asia/Dhaka'));
        $this->get(self::BASE.'?list=drafts')->assertInertia(fn (Assert $page) => $page->where('drafts.data.0.id',$id));
        $this->assertDatabaseCount('scenarios',0);
        DB::table('daily_challenge_settings')->where('id',1)->update(['enabled'=>false]);
        $this->get(self::BASE.'?list=drafts')->assertInertia(fn (Assert $page) => $page
            ->where('drafts.data.0.publication_block','Publishing automation is disabled.'));
    }

    public function test_run_history_loads_only_selected_view_and_validates_filters(): void
    {
        $history = self::BASE.'?section=setup&tab=history';
        $this->get($history)->assertInertia(fn (Assert $page) => $page->where('historyView','runs')->has('runs')->missing('publications')->missing('audit'));
        $this->get($history.'&history_view=publications')->assertInertia(fn (Assert $page) => $page->where('historyView','publications')->has('publications')->missing('runs')->missing('audit'));
        $this->get($history.'&history_view=audit')->assertInertia(fn (Assert $page) => $page->where('historyView','audit')->has('audit')->missing('runs')->missing('publications'));
        $this->get($history.'&run_status=failed')->assertInertia(fn (Assert $page) => $page->where('runStatus','failed'));
        $this->get($history.'&history_view=invalid')->assertNotFound();
        $this->get($history.'&run_status=invalid')->assertNotFound();
    }

    public function test_direct_release_allows_multiple_same_day_challenges_and_never_replays_one_draft(): void
    {
        DB::table('daily_challenge_settings')->where('id',1)->update(['enabled'=>false,'frequency'=>'weekly','workspace_rules'=>json_encode(['cover_enabled'=>false,'cooldown'=>7,'keywords'=>'Hybrid'])]);
        config()->set('pm-ai.enabled', false);
        $first = $this->draft();
        $second = $this->draft();
        $pending = $this->draft('Team leadership','pending_review');
        DB::table('ai_editorial_drafts')->where('id',$second)->update(['created_by_ai'=>false]);
        $this->post(self::BASE.'/drafts/'.$pending.'/release')->assertSessionHasErrors('action');
        foreach ([$first,$second] as $id) {
            $this->post(self::BASE.'/drafts/'.$id.'/release')->assertSessionHasNoErrors();
            $this->assertDatabaseHas('ai_editorial_drafts',['id'=>$id,'status'=>'published']);
        }
        $this->assertSame(2, DB::table('scenarios')->where('daily_slot','2026-12-08')->where('status','published')->count());
        $this->assertDatabaseHas('scenarios',['daily_slot'=>'2026-12-08','ai_generated'=>false]);
        $this->assertDatabaseCount('scenario_rubric_versions',2);
        $this->assertDatabaseCount('ai_requests',0);
        $this->post(self::BASE.'/drafts/'.$first.'/release')->assertSessionHasErrors('action');
        $this->assertDatabaseCount('scenarios',2);
        $this->get(self::BASE.'?list=published')->assertInertia(fn (Assert $page) => $page->has('published.data',2));
    }

    public function test_manual_release_requires_cover_when_enabled_and_reuses_ready_private_asset(): void
    {
        \Illuminate\Support\Facades\Storage::fake('local');
        \Illuminate\Support\Facades\Storage::fake('public');
        $id = $this->draft();
        DB::table('daily_challenge_settings')->where('id',1)->update(['workspace_rules'=>json_encode(['cover_enabled'=>true])]);
        $this->post(self::BASE.'/drafts/'.$id.'/release')->assertSessionHasErrors('action');
        $this->assertDatabaseCount('scenarios',0);
        $this->get(self::BASE.'?list=drafts')->assertInertia(fn (Assert $page) => $page->where('drafts.data.0.cover_ready',false));
        $path = 'daily-challenges/validated.webp';
        \Illuminate\Support\Facades\Storage::disk('local')->put($path, 'previously validated fixture');
        DB::table('ai_editorial_drafts')->where('id',$id)->update(['cover_status'=>'ready','cover_image_path'=>$path]);
        $this->post(self::BASE.'/drafts/'.$id.'/release')->assertSessionHasNoErrors();
        $this->assertDatabaseHas('scenarios',['slug'=>'supplier-delays-'.$id,'cover_image_path'=>$path]);
        \Illuminate\Support\Facades\Storage::disk('public')->assertExists($path);
        $this->assertDatabaseCount('scenarios',1);
    }

    public function test_published_recovery_reuses_private_cover_and_does_not_change_publication(): void
    {
        \Illuminate\Support\Facades\Storage::fake('local');
        \Illuminate\Support\Facades\Storage::fake('public');
        $id = $this->draft();
        $this->post(self::BASE.'/drafts/'.$id.'/release')->assertSessionHasNoErrors();
        $scenario = DB::table('scenarios')->where('slug','supplier-delays-'.$id)->first();
        DB::table('daily_challenge_settings')->where('id',1)->update(['workspace_rules'=>json_encode(['cover_enabled'=>true])]);
        $this->get(self::BASE.'?list=published')->assertInertia(fn (Assert $page) => $page->where('published.data.0.cover_draft_id',$id)->where('published.data.0.cover_ready',false));
        $path = 'daily-challenges/recovery.webp';
        \Illuminate\Support\Facades\Storage::disk('local')->put($path, 'previously validated fixture');
        DB::table('ai_editorial_drafts')->where('id',$id)->update(['cover_status'=>'ready','cover_image_path'=>$path]);
        $this->post(self::BASE.'/drafts/'.$id.'/cover',['scenario_id'=>$scenario->id])->assertSessionHasNoErrors();
        $this->assertDatabaseHas('scenarios',['id'=>$scenario->id,'cover_image_path'=>$path,'published_at'=>$scenario->published_at,'expires_at'=>$scenario->expires_at,'slug'=>$scenario->slug]);
        \Illuminate\Support\Facades\Storage::disk('public')->assertExists($path);
        $this->assertDatabaseCount('scenarios',1);
        $this->assertDatabaseCount('scenario_rubric_versions',1);
        $this->assertDatabaseCount('ai_requests',0);
        $this->post(self::BASE.'/drafts/'.$id.'/cover',['scenario_id'=>$scenario->id])->assertSessionHasNoErrors();
        $this->assertDatabaseCount('ai_requests',0);
    }

    public function test_image_retry_refuses_unknown_outcome_and_unrelated_scenario(): void
    {
        $id = $this->draft();
        $this->post(self::BASE.'/drafts/'.$id.'/release')->assertSessionHasNoErrors();
        $other = $this->draft();
        $this->post(self::BASE.'/drafts/'.$other.'/release')->assertSessionHasNoErrors();
        $scenario = DB::table('scenarios')->where('slug','supplier-delays-'.$id)->first();
        $unrelated = DB::table('scenarios')->where('slug','supplier-delays-'.$other)->first();
        DB::table('daily_challenge_settings')->where('id',1)->update(['workspace_rules'=>json_encode(['cover_enabled'=>true])]);
        DB::table('ai_editorial_drafts')->where('id',$id)->update(['cover_status'=>'unknown']);
        \Illuminate\Support\Facades\Queue::fake();
        $this->post(self::BASE.'/drafts/'.$id.'/cover',['scenario_id'=>$scenario->id,'retry'=>true])->assertSessionHasErrors('action');
        $this->post(self::BASE.'/drafts/'.$id.'/cover',['scenario_id'=>$unrelated->id,'retry'=>true])->assertSessionHasErrors('action');
        \Illuminate\Support\Facades\Queue::assertNothingPushed();
        $this->assertDatabaseHas('ai_editorial_drafts',['id'=>$id,'cover_status'=>'unknown']);
        $this->actingAs(User::factory()->create(['is_admin'=>false,'status'=>'active','email_verified_at'=>now()]))->post(self::BASE.'/drafts/'.$id.'/cover',['scenario_id'=>$scenario->id])->assertForbidden();
    }

    private function configureCoverProvider(): void
    {
        $model = 'gpt-image-cover-workflow-test';
        config()->set(['pm-ai.editorial_image_api_key'=>'synthetic-image-key', 'pm-ai.daily_cover_budget_hold_usd'=>0.30,
            'pm-ai.global_daily_budget_usd'=>10, 'pm-ai.global_monthly_budget_usd'=>100, 'pm-ai.editorial_budget_usd'=>5]);
        DB::table('ai_workspace_slots')->where('slot','editorial_image_api_key')->update(['credential_id'=>null,'model'=>$model,'image_size'=>'1024x1024']);
        DB::table('ai_workspace_models')->insert(['code'=>$model,'name'=>'Synthetic image model','enabled'=>true,'capability'=>'Image generation','availability'=>'Active','created_at'=>now(),'updated_at'=>now()]);
        DB::table('ai_model_prices')->insert(['model'=>$model,'effective_from'=>now()->subDay(),'input_usd_per_m'=>1,'cached_input_usd_per_m'=>0,'output_usd_per_m'=>2,'created_at'=>now(),'updated_at'=>now()]);
        DB::table('ai_workspace_feature_routes')->where('feature_code','scenario_generate')->update(['daily_usd'=>5]);
        foreach (['global_daily_budget_usd'=>10,'global_monthly_budget_usd'=>100,'editorial_budget_usd'=>5] as $scope=>$value) {
            DB::table('ai_workspace_limits')->updateOrInsert(['scope'=>$scope],['daily_usd'=>$value]);
        }
        app(\App\Domain\AI\Services\AiRuntimeSettings::class)->forget();
        app(\App\Domain\AI\Services\AiFeatureRouting::class)->forget();
    }

    public function test_approved_private_drafts_are_queued_by_scheduler_but_unapproved_test_drafts_are_not(): void
    {
        $this->configureCoverProvider();
        DB::table('daily_challenge_settings')->where('id',1)->update(['workspace_rules'=>json_encode(['cover_enabled'=>true])]);
        $approved = $this->draft();
        $pending = $this->draft('Team leadership','pending_review');
        \Illuminate\Support\Facades\Queue::fake();
        $this->artisan('daily-challenge:prepare-covers')->assertExitCode(0);
        \Illuminate\Support\Facades\Queue::assertPushed(\App\Domain\DailyChallenge\Jobs\GenerateDailyChallengeCover::class, fn ($job) => $job->draftId === $approved && $job->allowPrivateRelease);
        \Illuminate\Support\Facades\Queue::assertNotPushed(\App\Domain\DailyChallenge\Jobs\GenerateDailyChallengeCover::class, fn ($job) => $job->draftId === $pending);
    }

    public function test_published_missing_cover_is_generated_once_and_attached_to_existing_scenario(): void
    {
        $this->configureCoverProvider();
        \Illuminate\Support\Facades\Storage::fake('local');
        \Illuminate\Support\Facades\Storage::fake('public');
        \Illuminate\Support\Facades\Queue::fake();
        \Illuminate\Support\Facades\Http::preventStrayRequests();
        // Valid lossless 1024x1024 WebP, reused from existing image diagnostic tests.
        \Illuminate\Support\Facades\Http::fake([config('pm-ai.endpoint').'/images/generations'=>\Illuminate\Support\Facades\Http::response([
            'data'=>[['b64_json'=>'UklGRlAAAABXRUJQVlA4TEMAAAAv/8P/AAfQ//73v/8BgUCyv/kERfQ/4z//+c9//vOf//znP//5z3/+85///Oc///nPf/7zn//85z//+c9//vOf//zfAA==']], 'usage'=>['input_tokens'=>10,'output_tokens'=>20],
        ])]);
        $id = $this->draft();
        $this->post(self::BASE.'/drafts/'.$id.'/release')->assertSessionHasNoErrors();
        $scenario = DB::table('scenarios')->where('slug','supplier-delays-'.$id)->first();
        DB::table('daily_challenge_settings')->where('id',1)->update(['workspace_rules'=>json_encode(['cover_enabled'=>true])]);
        $this->post(self::BASE.'/drafts/'.$id.'/cover',['scenario_id'=>$scenario->id])->assertSessionHasNoErrors();
        $this->post(self::BASE.'/drafts/'.$id.'/cover',['scenario_id'=>$scenario->id])->assertSessionHasNoErrors();
        \Illuminate\Support\Facades\Queue::assertPushed(\App\Domain\DailyChallenge\Jobs\GenerateDailyChallengeCover::class, 1);
        $this->assertDatabaseHas('ai_editorial_drafts',['id'=>$id,'cover_status'=>'queued']);
        $job = new \App\Domain\DailyChallenge\Jobs\GenerateDailyChallengeCover($id, 'scenario_generate', true, $scenario->id);
        app()->call([$job,'handle']);
        app()->call([$job,'handle']);
        \Illuminate\Support\Facades\Http::assertSentCount(1);
        $path = DB::table('scenarios')->where('id',$scenario->id)->value('cover_image_path');
        $this->assertNotNull($path);
        \Illuminate\Support\Facades\Storage::disk('public')->assertExists($path);
        $this->assertDatabaseHas('ai_editorial_drafts',['id'=>$id,'status'=>'published','cover_status'=>'ready','cover_image_path'=>$path]);
        $this->assertDatabaseHas('scenarios',['id'=>$scenario->id,'published_at'=>$scenario->published_at,'expires_at'=>$scenario->expires_at]);
        $this->assertDatabaseCount('scenarios',1);
        $this->assertDatabaseCount('scenario_rubric_versions',1);
        $this->assertDatabaseHas('ai_requests',['subject_id'=>$id,'subject_type'=>'daily_challenge_image','status'=>'completed']);
    }

}
