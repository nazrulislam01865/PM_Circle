<?php

namespace Tests\Feature\Account;

use App\Domain\AI\Services\ResumeWritingGuidance;
use App\Domain\AI\Support\ResumeContactMask;
use App\Domain\Identity\Services\ResumeAssistantProfile;
use App\Domain\Identity\Services\ResumeHistory;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

final class ResumeHistoryTest extends TestCase
{
    use RefreshDatabase;

    private function saveDraft(User $user, string $summary): void
    {
        $snapshot = app(ResumeAssistantProfile::class)->snapshot($user->fresh());
        $this->actingAs($user)->post(route('member.resume-assistant.save'), [...$snapshot['fields'], 'summary' => $summary,
            'document' => $snapshot['document'], 'version' => $snapshot['version'], 'action' => 'draft'])
            ->assertRedirect()->assertSessionHasNoErrors();
    }

    public function test_saves_are_listed_with_changes_and_stay_private(): void
    {
        $user = User::factory()->create(['onboarding_step' => 3]);
        $this->saveDraft($user, 'First summary');
        $this->saveDraft($user, 'First summary');
        $this->saveDraft($user, 'Second summary');

        $versions = $this->actingAs($user)->getJson(route('member.resume-assistant.history'))->assertOk()
            ->assertJsonCount(2, 'versions')->json('versions');
        $this->assertSame([['label' => 'Summary', 'before' => 'First summary', 'after' => 'Second summary']], $versions[0]['changes']);
        $this->assertTrue($versions[1]['first']);
        $this->assertContains(['label' => 'Summary', 'text' => 'First summary'], $versions[1]['content']);
        $this->assertStringNotContainsString('summary', DB::table('resume_versions')->value('payload'));

        $older = $versions[1]['id'];
        $this->getJson(route('member.resume-assistant.history.show', $older))->assertOk()
            ->assertJsonPath('fields.summary', 'First summary')->assertJsonMissingPath('fields.email');

        $other = User::factory()->create(['onboarding_step' => 3]);
        $this->actingAs($other)->getJson(route('member.resume-assistant.history'))->assertJsonCount(0, 'versions');
        $this->getJson(route('member.resume-assistant.history.show', $older))->assertNotFound();
        $this->deleteJson(route('member.resume-assistant.history.clear'))->assertNoContent();
        $this->assertDatabaseCount('resume_versions', 2);
        $this->actingAs($user)->deleteJson(route('member.resume-assistant.history.clear'))->assertNoContent();
        $this->assertDatabaseCount('resume_versions', 0);
    }

    public function test_a_member_can_delete_only_their_own_draft(): void
    {
        $user = User::factory()->create(['onboarding_step' => 3]);
        $other = User::factory()->create(['onboarding_step' => 3]);
        $this->saveDraft($other, 'Other summary');
        $this->saveDraft($user, 'My summary');

        $this->actingAs($user)->delete(route('member.resume-assistant.draft.destroy'))->assertRedirect();

        $this->assertNull(session('resume_assistant.'.$user->id));
        $this->assertDatabaseMissing('resume_versions', ['user_id' => $user->id]);
        $this->assertDatabaseHas('resume_versions', ['user_id' => $other->id]);
    }

    public function test_only_the_latest_versions_are_kept(): void
    {
        $user = User::factory()->create(['onboarding_step' => 3]);
        foreach (range(1, ResumeHistory::KEEP + 3) as $number) {
            app(ResumeHistory::class)->record($user->id, 'draft', ['summary' => "Summary $number", 'document' => []]);
        }
        $this->assertDatabaseCount('resume_versions', ResumeHistory::KEEP);
        $this->assertSame('Summary 23', app(ResumeHistory::class)->list($user->id)[0]['changes'][0]['after']);
    }

    public function test_contact_details_are_masked_before_ai_and_restored_after_import(): void
    {
        $text = "Samira Rahman\nsamira@example.com | +880 1712-345678 | (555) 010-9999\nPM, 2019 - 2021\nStudy 2022-2025\nIntern 2022 2025-26\nDOI 10.1109/ACCESS.2023.1234567";
        $safe = ResumeContactMask::redact($text, 'Samira Rahman');
        foreach (['Samira', '@example', '345678', '010-9999'] as $private) {
            $this->assertStringNotContainsString($private, $safe);
        }
        foreach (['2019 - 2021', '2022-2025', '2022 2025-26', '10.1109/ACCESS.2023.1234567'] as $kept) {
            $this->assertStringContainsString($kept, $safe);
        }
        [$masked, $tokens] = ResumeContactMask::tokenize($text);
        $this->assertStringNotContainsString('345678', $masked);
        $this->assertSame([$text], ResumeContactMask::restore([$masked], $tokens));
    }

    public function test_tailoring_rules_replace_a_goal_for_another_role(): void
    {
        $this->assertStringContainsString('replace that goal with the target role', ResumeWritingGuidance::TAILORING);
    }
}
