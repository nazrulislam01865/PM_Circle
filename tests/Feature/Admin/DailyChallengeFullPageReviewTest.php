<?php

namespace Tests\Feature\Admin;

use App\Models\User;
use Database\Seeders\DailyChallengeAiSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Crypt;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Inertia\Testing\AssertableInertia as Assert;
use Tests\TestCase;

final class DailyChallengeFullPageReviewTest extends TestCase
{
    use RefreshDatabase;

    private const BASE = '/pmwayadmin/ai/daily-challenge/workspace';

    public function test_review_loads_one_draft_and_private_cover_without_exposing_content_on_list(): void
    {
        $this->seed(DailyChallengeAiSeeder::class);
        $this->actingAs(User::factory()->create(['is_admin' => true, 'status' => 'active', 'email_verified_at' => now()]));
        $this->withoutVite();
        Storage::fake('local');
        $path = 'daily-challenges/'.Str::uuid().'.png';
        Storage::disk('local')->put($path, base64_decode('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+X7ZkAAAAASUVORK5CYII='));
        $content = [
            'title' => 'Supplier delays', 'summary' => 'Review the options.', 'situation' => 'A supplier faces a delay.',
            'learner_prompt' => 'What would you do?', 'known_facts' => ['A deadline exists', 'Negotiation is possible'],
            'topics' => ['Planning', 'Risk'], 'difficulty' => 'Intermediate', 'focus' => 'Procurement',
            'rubric_criteria' => \Tests\Support\AiResponsesFixture::rubric(),
        ];
        $id = DB::table('ai_editorial_drafts')->insertGetId([
            'feature' => 'scenario_generate', 'slot_key' => 'daily-test:'.Str::uuid().':1',
            'status' => 'pending_review', 'payload_encrypted' => Crypt::encryptString(json_encode($content)),
            'cover_status' => 'ready', 'cover_image_path' => $path, 'created_at' => now(), 'updated_at' => now(),
        ]);
        $this->get(self::BASE.'?section=challenges&list=drafts')->assertOk()
            ->assertInertia(fn (Assert $page) => $page->missing('drafts.data.0.review_content'));
        $this->get(self::BASE.'?section=challenges&list=drafts&draft_page=2&draft='.$id)->assertOk()
            ->assertInertia(fn (Assert $page) => $page->where('reviewDraftId', $id)
                ->where('reviewReturnPage', 2)->has('drafts.data', 1)
                ->where('drafts.data.0.review_content.title', 'Supplier delays')
                ->where('drafts.data.0.cover_ready', true));
        $this->get(self::BASE.'/drafts/'.$id.'/cover-preview')->assertOk()
            ->assertHeader('Content-Type', 'image/png');
        Storage::disk('local')->delete($path);
        $this->get(self::BASE.'/drafts/'.$id.'/cover-preview')->assertNotFound();
        $this->actingAs(User::factory()->create(['is_admin' => false, 'status' => 'active', 'email_verified_at' => now()]));
        $this->get(self::BASE.'/drafts/'.$id.'/cover-preview')->assertForbidden();
    }
}
