<?php

namespace Tests\Feature\AI;

use App\Domain\DailyChallenge\Services\GenerationFailureNotifier;
use App\Models\User;
use Database\Seeders\DailyChallengeAiSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Crypt;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Queue;
use Illuminate\Support\Str;
use Inertia\Testing\AssertableInertia as Assert;
use Tests\TestCase;

final class DailyChallengeFailureAndImageWorkspaceTest extends TestCase
{
    use RefreshDatabase;

    private const BASE = '/pmwayadmin/ai/daily-challenge/workspace';
    private const AI = '/pmwayadmin/ai/workspace';

    private function admin(): User
    {
        return User::factory()->create(['is_admin'=>true,'status'=>'active','email_verified_at'=>now()]);
    }

    public function test_failed_tab_keeps_attempt_causes_and_notifies_only_admins_once(): void
    {
        $this->seed(DailyChallengeAiSeeder::class);
        $admin = $this->admin();
        $member = User::factory()->create(['is_admin'=>false,'status'=>'active','email_verified_at'=>now()]);
        $this->actingAs($admin)->withoutVite();
        Queue::fake();
        $draft = DB::table('ai_editorial_drafts')->insertGetId(['feature'=>'scenario_generate','slot_key'=>'daily-test:'.Str::uuid(),'status'=>'failed','generation_attempts'=>2,'created_at'=>now(),'updated_at'=>now()]);
        $request = ['request_uuid'=>(string) Str::uuid(),'feature_code'=>'scenario_generate','subject_type'=>'editorial_draft','subject_id'=>$draft,'status'=>'failed','model'=>'gpt-5-nano','payload_encrypted'=>Crypt::encryptString('{}'),'completed_at'=>now(),'created_at'=>now(),'updated_at'=>now()];
        DB::table('ai_requests')->insert($request+['error_code'=>'INVALID_TAGS']);
        $latest = DB::table('ai_requests')->insertGetId(array_replace($request,['request_uuid'=>(string) Str::uuid(),'error_code'=>'PROVIDER_RATE_LIMITED']));
        DB::table('ai_editorial_drafts')->where('id',$draft)->update(['request_id'=>$latest]);
        $this->get(self::BASE.'?list=failed')->assertInertia(fn (Assert $page)=>$page->where('challengeList','failed')->has('drafts.data',1)->has('drafts.data.0.attempt_history',2)->where('drafts.data.0.attempt_history.0.error_code','INVALID_TAGS')->where('drafts.data.0.attempt_history.1.error_code','PROVIDER_RATE_LIMITED')->where('drafts.data.0.can_retry',true));
        $this->get(self::BASE.'?list=drafts')->assertInertia(fn (Assert $page)=>$page->has('drafts.data',0));
        GenerationFailureNotifier::send($draft,$latest);
        GenerationFailureNotifier::send($draft,$latest);
        $this->assertDatabaseHas('notifications',['notifiable_id'=>$admin->id,'event_key'=>'daily-challenge-failed:'.$latest]);
        $message = json_decode(DB::table('notifications')->where('event_key','daily-challenge-failed:'.$latest)->where('notifiable_id',$admin->id)->value('data'), true)['message'];
        $this->assertStringContainsString('The AI provider has reached its request or token rate limit.', $message);
        $this->assertStringNotContainsString('PROVIDER_RATE_LIMITED', $message);
        $this->assertSame(1,DB::table('notifications')->where('event_key','daily-challenge-failed:'.$latest)->where('notifiable_id',$admin->id)->count());
        $this->assertDatabaseMissing('notifications',['notifiable_id'=>$member->id,'event_key'=>'daily-challenge-failed:'.$latest]);
        $this->getJson('/pmwayadmin/notifications/feed')->assertOk()->assertJsonFragment(['title'=>'Daily Challenge generation failed']);
    }

    public function test_shared_image_picker_uses_registry_and_protects_assigned_credentials(): void
    {
        $this->actingAs($this->admin());
        $provider=DB::table('ai_workspace_providers')->where('adapter','openai')->where('status','Active')->value('id');
        $key=DB::table('ai_workspace_credentials')->insertGetId(['slot'=>'daily_challenge_api_key','provider_id'=>$provider,'name'=>'Test shared key','suffix'=>'test','secret_encrypted'=>Crypt::encryptString('synthetic-test-secret'),'enabled'=>true,'created_at'=>now(),'updated_at'=>now()]);
        $model='gpt-image-workspace-test';
        DB::table('ai_workspace_models')->insert(['code'=>$model,'name'=>'Test image model','enabled'=>true,'capability'=>'Image generation','availability'=>'Active','created_at'=>now(),'updated_at'=>now()]);
        $this->getJson(self::AI.'/image-connection')->assertOk()->assertJsonFragment(['value'=>$model,'disabled'=>true])->assertJsonFragment(['name'=>'Test shared key'])->assertDontSee('synthetic-test-secret');
        $this->putJson(self::AI.'/image-connection',['model'=>$model,'credential_id'=>$key,'expected_model'=>config('pm-ai.daily_cover_model')])->assertUnprocessable();
        DB::table('ai_workspace_slots')->where('slot','editorial_image_api_key')->update(['credential_id'=>$key]);
        $this->deleteJson(self::AI.'/credentials/'.$key)->assertUnprocessable();
        DB::table('ai_workspace_slots')->where('slot','editorial_image_api_key')->update(['credential_id'=>null]);
        $this->deleteJson(self::AI.'/credentials/'.$key)->assertOk();
        $this->assertDatabaseMissing('ai_workspace_credentials',['id'=>$key]);
    }
    public function test_image_catalogue_lists_all_active_image_models_and_requires_pricing(): void
    {
        $admin = $this->admin();
        $this->actingAs($admin);
        $url = self::AI.'/image-connection';
        $options = collect($this->getJson($url)->assertOk()->json('models'))->keyBy('value');
        foreach (['gpt-image-2.6-sunburst', 'gpt-image-2.6-flare', 'gpt-image-2.5-sunburst', 'gpt-image-2.5-flare', 'chatgpt-image-latest'] as $code) {
            $this->assertTrue($options->has($code));
        }
        $code = 'gpt-image-future-test';
        $this->postJson(self::AI.'/models', ['name'=>'Future image model','code'=>$code,'provider'=>'openai','capability'=>'Image generation','enabled'=>true,'availability'=>'Active'])->assertOk();
        $this->getJson($url)->assertOk()->assertJsonFragment(['value'=>$code,'label'=>$code.' · Model price required','disabled'=>true]);
        $this->assertNotContains($code, app(\App\Domain\AI\Services\AiRuntimeSettings::class)->allowedModels());
        $this->postJson('/pmwayadmin/ai/model-prices', ['model'=>$code,'input_usd_per_m'=>5,'cached_input_usd_per_m'=>0,'output_usd_per_m'=>10,'reason'=>'Synthetic price for test only'])->assertCreated();
        $this->getJson($url)->assertOk()->assertJsonFragment(['value'=>$code,'label'=>$code,'disabled'=>false]);
        $id = DB::table('ai_workspace_models')->where('code',$code)->value('id');
        $this->putJson(self::AI.'/models/'.$id, ['name'=>'Future image model','code'=>$code,'provider'=>'openai','capability'=>'Image generation','enabled'=>false,'availability'=>'Disabled'])->assertOk();
        $this->getJson($url)->assertOk()->assertJsonMissing(['value'=>$code]);
    }

    public function test_mainline_image_model_needs_only_its_own_price_and_accepts_zero_input_price(): void
    {
        $this->actingAs($this->admin());
        $code = 'gpt-6-luna';
        DB::table('ai_workspace_models')->updateOrInsert(['code'=>$code,'capability'=>'Image generation'], ['name'=>'Luna image','enabled'=>true,'availability'=>'Active','created_at'=>now(),'updated_at'=>now()]);
        DB::table('ai_model_prices')->whereIn('model', [$code,'gpt-image-2.5-flare'])->delete();
        $this->postJson('/pmwayadmin/ai/model-prices', ['model'=>$code,'input_usd_per_m'=>0,'cached_input_usd_per_m'=>0,'output_usd_per_m'=>10,'reason'=>'Synthetic price for test only'])->assertCreated();
        $option = fn () => collect($this->getJson(self::AI.'/image-connection')->assertOk()->json('models'))->firstWhere('value',$code);
        $this->assertSame([], $option()['missing_prices']);
        $this->assertFalse($option()['disabled']);
        $this->assertTrue(\App\Domain\AI\Services\EditorialImageConnection::priced($code));
    }

    public function test_invalid_custom_image_size_is_rejected_before_provider_request(): void
    {
        $this->actingAs($this->admin());
        \Illuminate\Support\Facades\Http::fake();
        $slot = DB::table('ai_workspace_slots')->where('slot', 'editorial_image_api_key')->first();
        $payload = ['credential_id'=>1, 'model'=>'gpt-image-2.6-flare', 'expected_model'=>$slot->model ?? config('pm-ai.daily_cover_model'), 'expected_size'=>$slot->image_size, 'expected_credential_id'=>$slot->credential_id];
        foreach (['1536x865', '1200x400', '3840x3840'] as $size) {
            $this->putJson(self::AI.'/image-connection', $payload+['size'=>$size])->assertUnprocessable()->assertJsonValidationErrors('size');
        }
        $this->putJson(self::AI.'/image-connection', array_replace($payload, ['model'=>'gpt-image-1.5', 'size'=>'1536x864']))->assertUnprocessable()->assertJsonValidationErrors('size');
        \Illuminate\Support\Facades\Http::assertNothingSent();
        $this->assertSame($slot->image_size, DB::table('ai_workspace_slots')->where('slot', 'editorial_image_api_key')->value('image_size'));
    }

}
