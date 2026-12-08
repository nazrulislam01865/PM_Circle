<?php

namespace Tests\Feature\Members;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

final class CommentMentionSuggestionsTest extends TestCase
{
    use RefreshDatabase;

    public function test_suggestions_are_limited_to_followed_visible_members_and_search_is_case_insensitive(): void
    {
        $viewer = User::factory()->create(['onboarding_step' => 3]);
        $visible = User::factory()->create(['name' => 'Amina Rahman', 'onboarding_step' => 3]);
        $private = User::factory()->create(['name' => 'Amina Private', 'onboarding_step' => 3]);
        $hiddenName = User::factory()->create(['name' => 'Amina Hidden', 'onboarding_step' => 3]);
        $stranger = User::factory()->create(['name' => 'Amina Stranger', 'onboarding_step' => 3]);
        $visible->profile()->create(['visibility' => 'public']);
        $private->profile()->create(['visibility' => 'private']);
        $hiddenName->profile()->create(['visibility' => 'public', 'field_visibility' => ['full_name' => 'private']]);
        $stranger->profile()->create(['visibility' => 'public']);
        foreach ([$visible, $private, $hiddenName] as $member) {
            DB::table('member_follows')->insert(['follower_id' => $viewer->id, 'followed_id' => $member->id, 'created_at' => now(), 'updated_at' => now()]);
        }

        $this->getJson('/members/mention-suggestions?q=amina')->assertUnauthorized();
        $this->actingAs($viewer)->getJson('/members/mention-suggestions?q=AMINA')
            ->assertOk()->assertJsonCount(1, 'data')->assertJsonPath('data.0.id', $visible->id);
        $this->getJson('/members/mention-suggestions?q=Amina%20Rahman')
            ->assertOk()->assertJsonCount(1, 'data');
        $this->getJson('/members/mention-suggestions?q=missing')
            ->assertOk()->assertJsonCount(0, 'data');
    }
}
