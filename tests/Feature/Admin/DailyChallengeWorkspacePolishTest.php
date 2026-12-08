<?php

namespace Tests\Feature\Admin;

use App\Domain\AI\Services\AiEditorialService;
use App\Models\User;
use Database\Seeders\DailyChallengeAiSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Crypt;
use Illuminate\Support\Str;
use Inertia\Testing\AssertableInertia as Assert;
use Tests\TestCase;

final class DailyChallengeWorkspacePolishTest extends TestCase
{
    use RefreshDatabase;

    private const BASE = '/admin/ai/daily-challenge/workspace';

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(DailyChallengeAiSeeder::class);
        $this->actingAs(User::factory()->create(['is_admin' => true, 'status' => 'active', 'email_verified_at' => now()]));
        $this->withoutVite();
    }

    public function test_generation_limit_does_not_consume_the_read_or_manual_draft_budget(): void
    {
        for ($i = 0; $i < 5; $i++) {
            $this->postJson(self::BASE.'/drafts', ['mode' => 'test', 'key' => 'invalid'])->assertUnprocessable();
        }
        $this->postJson(self::BASE.'/drafts', ['mode' => 'test', 'key' => 'invalid'])->assertStatus(429);
        $this->get(self::BASE.'?section=challenges')->assertOk();
        $this->post(self::BASE.'/drafts', ['mode' => 'manual', 'key' => (string) Str::uuid()])->assertRedirect();
        $this->assertDatabaseCount('ai_editorial_drafts', 1);
    }

    public function test_review_filter_and_save_and_approve_use_the_same_reviewed_content(): void
    {
        config()->set('pm-ai.enabled', true);
        config()->set('pm-ai.editorial_enabled', true);
        DB::table('daily_challenge_settings')->where('id', 1)->update([
            'enabled' => true, 'auto_publish' => false, 'generate_time' => '06:00', 'publish_time' => '09:00',
        ]);
        $content = [
            'title' => 'Supplier delays', 'summary' => 'Review the options.', 'situation' => 'A supplier faces a delay.',
            'learner_prompt' => 'What would you do?', 'known_facts' => ['A deadline exists', 'Negotiation is possible'],
            'topics' => ['Procurement'], 'difficulty' => 'Intermediate', 'focus' => 'Procurement',
            'rubric_criteria' => [['key' => 'risk', 'description' => 'Assess the risk', 'max_points' => 5], ['key' => 'action', 'description' => 'Choose an action', 'max_points' => 5]],
        ];
        $id = DB::table('ai_editorial_drafts')->insertGetId([
            'feature' => 'scenario_generate', 'slot_key' => 'daily-scenario:'.now('Asia/Dhaka')->toDateString(),
            'status' => 'pending_review', 'payload_encrypted' => Crypt::encryptString(json_encode($content)),
            'publication_at' => now()->addHour(), 'created_at' => now(), 'updated_at' => now(),
        ]);
        $this->get(self::BASE.'?section=challenges&status=pending_approval')->assertOk()
            ->assertInertia(fn (Assert $page) => $page->where('drafts.data.0.id', $id)->where('drafts.data.0.status', 'pending_review'));
        $invalid = $content;
        $invalid['rubric_criteria'][0]['max_points'] = 4;
        $this->putJson(self::BASE.'/drafts/'.$id, ['content' => $invalid, 'approve' => true])->assertUnprocessable();
        $this->assertDatabaseHas('ai_editorial_drafts', ['id' => $id, 'status' => 'pending_review']);
        $content['title'] = 'Reviewed supplier delays';
        $this->put(self::BASE.'/drafts/'.$id, ['content' => $content, 'approve' => true])->assertSessionHasNoErrors();
        $row = DB::table('ai_editorial_drafts')->find($id);
        $this->assertSame('approved', $row->status);
        $this->assertEquals(auth()->id(), $row->reviewed_by);
        $this->assertSame($content['title'], json_decode(Crypt::decryptString($row->payload_encrypted), true)['title']);
        $this->assertDatabaseHas('ai_audit_events', ['subject_id' => $id, 'action' => 'editorial.approve']);
        $this->assertNull(app(AiEditorialService::class)->publishAutomatedScenario($id));
        $this->assertDatabaseCount('scenarios', 0);
        $this->get(self::BASE.'?section=challenges&status=pending_approval')->assertOk()
            ->assertInertia(fn (Assert $page) => $page->has('drafts.data', 0));
    }
    public function test_reviewed_test_draft_can_be_explicitly_scheduled_after_private_approval(): void
    {
        $content = [
            'title' => 'Supplier delays', 'summary' => 'Review the options.', 'situation' => 'A supplier faces a delay.',
            'learner_prompt' => 'What would you do?', 'known_facts' => ['A deadline exists', 'Negotiation is possible'],
            'topics' => ['Planning', 'Risk'], 'difficulty' => 'Intermediate', 'focus' => 'Procurement',
            'rubric_criteria' => [['key' => 'risk', 'description' => 'Assess the risk', 'max_points' => 5], ['key' => 'action', 'description' => 'Choose an action', 'max_points' => 5]],
        ];
        $slot = 'daily-test:'.Str::uuid().':1';
        $id = DB::table('ai_editorial_drafts')->insertGetId([
            'feature' => 'scenario_generate', 'slot_key' => $slot, 'status' => 'pending_review',
            'payload_encrypted' => Crypt::encryptString(json_encode($content)),
            'publication_at' => null, 'created_at' => now(), 'updated_at' => now(),
        ]);
        $this->get(self::BASE.'?section=challenges&status=pending_approval')->assertOk()
            ->assertInertia(fn (Assert $page) => $page->where('drafts.data.0.id', $id));
        $invalid = $content;
        $invalid['rubric_criteria'][0]['max_points'] = 4;
        $this->putJson(self::BASE.'/drafts/'.$id, ['content' => $invalid, 'approve' => true])->assertUnprocessable();
        $this->assertDatabaseHas('ai_editorial_drafts', ['id' => $id, 'status' => 'pending_review']);
        $this->put(self::BASE.'/drafts/'.$id, ['content' => $content, 'approve' => true])->assertSessionHasNoErrors();
        $this->assertDatabaseHas('ai_editorial_drafts', ['id' => $id, 'status' => 'approved', 'slot_key' => $slot, 'publication_at' => null, 'reviewed_by' => auth()->id()]);
        $this->assertNull(app(AiEditorialService::class)->publishAutomatedScenario($id));
        $date = now('Asia/Dhaka')->addDay()->toDateString();
        $this->post(self::BASE.'/drafts/'.$id.'/assign', ['date' => $date])->assertSessionHasNoErrors();
        $this->assertDatabaseHas('ai_editorial_drafts', ['id' => $id, 'status' => 'approved', 'slot_key' => 'daily-scenario:'.$date]);
        $this->assertDatabaseCount('scenarios', 0);
    }

    public function test_challenge_drafts_have_numbered_server_pagination(): void
    {
        $rows = [];
        for ($i = 0; $i < 12; $i++) {
            $rows[] = ['feature' => 'scenario_generate', 'slot_key' => 'daily-test:'.Str::uuid().':1',
                'status' => 'failed', 'created_at' => now(), 'updated_at' => now()];
        }
        DB::table('ai_editorial_drafts')->insert($rows);
        $this->get(self::BASE.'?section=challenges&status=test')->assertOk()
            ->assertInertia(fn (Assert $page) => $page->has('drafts.data', 10)->where('drafts.total', 12)
                ->where('drafts.current_page', 1)->where('drafts.last_page', 2)->has('drafts.links', 4));
        $this->get(self::BASE.'?section=challenges&status=test&draft_page=2')->assertOk()
            ->assertInertia(fn (Assert $page) => $page->has('drafts.data', 2)->where('drafts.total', 12)
                ->where('drafts.current_page', 2)->where('drafts.from', 11)->where('drafts.to', 12));
    }
}
