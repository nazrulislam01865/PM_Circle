<?php

namespace Tests\Feature\Admin;

use App\Models\AdminRole;
use App\Models\User;
use Database\Seeders\DailyChallengeAiSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Crypt;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Inertia\Testing\AssertableInertia as Assert;
use Tests\TestCase;

final class DailyChallengeDeletionTest extends TestCase
{
    use RefreshDatabase;

    private const BASE = '/pmwayadmin/ai/daily-challenge/workspace';

    protected function setUp(): void
    {
        parent::setUp();
        $this->withoutVite();
        $this->seed(DailyChallengeAiSeeder::class);
        $this->actingAs(User::factory()->create(['is_admin' => true, 'status' => 'active', 'email_verified_at' => now()]));
    }

    private function draft(string $status, string $feature = 'scenario_generate'): int
    {
        return DB::table('ai_editorial_drafts')->insertGetId([
            'feature' => $feature, 'slot_key' => 'daily-test:'.Str::uuid().':1',
            'status' => $status, 'created_at' => now(), 'updated_at' => now(),
        ]);
    }

    private function generation(int $draft, string $status): int
    {
        $id = DB::table('ai_requests')->insertGetId([
            'request_uuid' => (string) Str::uuid(), 'feature_code' => 'scenario_generate',
            'subject_type' => 'editorial_draft', 'subject_id' => $draft, 'status' => $status,
            'model' => 'gpt-5-nano', 'payload_encrypted' => Crypt::encryptString('{}'),
            'created_at' => now(), 'updated_at' => now(),
        ]);
        DB::table('ai_editorial_drafts')->where('id', $draft)->update(['request_id' => $id]);

        return $id;
    }

    private function scenario(string $status = 'published', bool $daily = true): int
    {
        return DB::table('scenarios')->insertGetId([
            'slug' => 'challenge-'.Str::uuid(), 'title' => 'Test challenge', 'summary' => 'Summary',
            'situation' => 'A case', 'known_facts' => '[]', 'topics' => '[]', 'focus' => 'Risk',
            'status' => $status, 'daily_slot' => $daily ? now('Asia/Dhaka')->toDateString() : null,
            'published_at' => now()->subHour(), 'created_at' => now(), 'updated_at' => now(),
        ]);
    }

    public function test_drafts_failed_and_unknown_requests_disappear_without_erasing_accounting(): void
    {
        $pending = $this->draft('pending_review');
        $failed = $this->draft('failed');
        $unknown = $this->draft('queued');
        $request = $this->generation($unknown, 'provider_status_unknown');
        foreach ([$pending, $failed, $unknown] as $id) {
            $this->from(self::BASE)->delete(self::BASE.'/drafts/'.$id)->assertRedirect(self::BASE);
            $this->assertDatabaseHas('ai_editorial_drafts', ['id' => $id, 'status' => 'deleted']);
        }
        $this->assertDatabaseHas('ai_requests', ['id' => $request, 'status' => 'provider_status_unknown']);
        foreach (['drafts', 'failed'] as $list) {
            $this->get(self::BASE.'?list='.$list)->assertOk()->assertInertia(fn (Assert $page) => $page->has('drafts.data', 0));
        }
        $this->getJson(self::BASE.'/drafts/'.$unknown)->assertNotFound();
        $this->assertDatabaseHas('ai_audit_events', ['action' => 'daily_challenge.draft.delete', 'subject_id' => $unknown]);
    }

    public function test_active_generation_and_other_features_cannot_be_deleted_here(): void
    {
        $active = $this->draft('queued');
        $this->generation($active, 'running');
        $this->delete(self::BASE.'/drafts/'.$active)->assertStatus(409);
        $cover = $this->draft('approved');
        DB::table('ai_editorial_drafts')->where('id', $cover)->update(['cover_status' => 'queued']);
        $this->delete(self::BASE.'/drafts/'.$cover)->assertStatus(409);
        $this->delete(self::BASE.'/drafts/'.$this->draft('published'))->assertStatus(409);
        $this->delete(self::BASE.'/drafts/'.$this->draft('failed', 'trend_draft'))->assertNotFound();
        $this->delete(self::BASE.'/published/'.$this->scenario(daily: false))->assertNotFound();
    }

    public function test_published_and_closed_challenges_are_hidden_but_member_responses_retained(): void
    {
        $published = $this->scenario();
        $closed = $this->scenario('closed');
        $member = User::factory()->create();
        $response = DB::table('scenario_responses')->insertGetId([
            'scenario_id' => $published, 'user_id' => $member->id, 'body' => 'Member answer',
            'created_at' => now(), 'updated_at' => now(),
        ]);
        foreach ([$published, $closed] as $id) {
            $slug = DB::table('scenarios')->where('id', $id)->value('slug');
            $this->from(self::BASE.'?list=published')->delete(self::BASE.'/published/'.$id)->assertRedirect(self::BASE.'?list=published');
            $this->assertDatabaseHas('scenarios', ['id' => $id, 'status' => 'deleted']);
            $this->get('/scenarios/'.$slug)->assertNotFound();
            $this->put('/pmwayadmin/ai/daily-challenge/'.$id.'/expires', ['expires_at' => now()->subMinutes(5)->toISOString(), 'reason' => 'Attempted expiry change'])->assertNotFound();
        }
        $this->assertDatabaseHas('scenario_responses', ['id' => $response, 'scenario_id' => $published]);
        $this->get(self::BASE.'?list=published')->assertOk()->assertInertia(fn (Assert $page) => $page->has('published.data', 0));
    }

    public function test_staff_must_have_daily_view_and_delete_permission(): void
    {
        $role = AdminRole::query()->create(['name' => 'Daily viewer', 'level' => 10, 'permissions' => ['daily.view']]);
        $staff = User::factory()->create(['is_admin' => true, 'status' => 'active', 'email_verified_at' => now(), 'admin_role_id' => $role->id]);
        $draft = $this->draft('failed');
        $scenario = $this->scenario();
        $this->actingAs($staff)->deleteJson(self::BASE.'/drafts/'.$draft)->assertForbidden();
        $this->deleteJson(self::BASE.'/published/'.$scenario)->assertForbidden();
        $role->update(['permissions' => ['daily.view', 'daily.delete']]);
        $this->actingAs($staff->fresh())->from(self::BASE)->delete(self::BASE.'/drafts/'.$draft)->assertRedirect(self::BASE);
        $this->assertDatabaseHas('ai_editorial_drafts', ['id' => $draft, 'status' => 'deleted']);
    }
}
