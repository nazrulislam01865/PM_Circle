<?php

namespace Tests\Feature\Community;

use App\Models\Scenario;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Inertia\Testing\AssertableInertia as Assert;
use Tests\TestCase;

final class ScenarioSavedLibraryTest extends TestCase
{
    use RefreshDatabase;

    private function scenario(string $slug, string $status = 'published'): Scenario
    {
        return Scenario::create([
            'slug' => $slug, 'title' => $slug, 'summary' => 'Example',
            'situation' => 'A stakeholder requests a change', 'known_facts' => [],
            'topics' => ['Project Management'], 'focus' => 'Change control',
            'status' => $status, 'published_at' => now()->subMinute(), 'expires_at' => now()->addDay(),
        ]);
    }

    public function test_saved_library_is_viewer_scoped_and_unsaving_removes_only_the_bookmark(): void
    {
        $this->withoutVite();
        $member = User::factory()->create(['onboarding_step' => 3, 'status' => 'active']);
        $other = User::factory()->create(['onboarding_step' => 3, 'status' => 'active']);
        $mine = $this->scenario('saved-by-me', 'closed');
        $theirs = $this->scenario('saved-by-other');
        $this->actingAs($other)->post("/scenarios/{$theirs->id}/bookmark")->assertRedirect();
        $this->actingAs($member)->post("/scenarios/{$mine->id}/bookmark")->assertRedirect();
        $this->post("/scenarios/{$mine->id}/bookmark")->assertRedirect();
        $this->postJson("/scenarios/{$mine->id}/reactions", ['type' => 'like'])->assertOk();
        $this->get('/daily-challenge?tab=saved')->assertOk()->assertInertia(fn (Assert $page) => $page
            ->component('scenarios/Index')->where('filters.tab', 'saved')->where('scenarios.total', 1)
            ->where('scenarios.data.0.id', $mine->id)->where('scenarios.data.0.viewer_bookmarked', true)
            ->where('scenarios.data.0.viewer_reaction', 'like')->where('scenarios.data.0.reactions_count', 1)->has('scenarios.data.0.expires_at'));
        $this->delete("/scenarios/{$mine->id}/bookmark")->assertRedirect();
        $this->get('/daily-challenge?tab=saved')->assertOk()->assertInertia(fn (Assert $page) => $page
            ->where('scenarios.total', 0));
        $this->assertDatabaseHas('scenario_reactions', ['scenario_id' => $mine->id, 'user_id' => $member->id, 'type' => 'like']);
        $this->assertDatabaseHas('scenario_reactions', ['scenario_id' => $theirs->id, 'user_id' => $other->id, 'type' => 'save']);
    }

    public function test_library_projects_all_reactions_and_selected_type_without_counting_bookmarks(): void
    {
        $this->withoutVite();
        $member = User::factory()->create(['onboarding_step' => 3, 'status' => 'active']);
        $other = User::factory()->create(['onboarding_step' => 3, 'status' => 'active']);
        $scenario = $this->scenario('reaction-picker-library');
        $this->actingAs($other)->postJson("/scenarios/{$scenario->id}/reactions", ['type' => 'wow'])->assertOk();
        $this->actingAs($member)->post("/scenarios/{$scenario->id}/bookmark")->assertRedirect();
        $this->postJson("/scenarios/{$scenario->id}/reactions", ['type' => 'love'])
            ->assertOk()->assertJson(['reaction' => 'love', 'count' => 2]);
        $this->get('/daily-challenge')->assertOk()->assertInertia(fn (Assert $page) => $page
            ->where('scenarios.data.0.id', $scenario->id)
            ->where('scenarios.data.0.viewer_reaction', 'love')
            ->where('scenarios.data.0.reactions_count', 2)
            ->where('scenarios.data.0.viewer_bookmarked', true));
        $this->postJson("/scenarios/{$scenario->id}/reactions", ['type' => 'haha'])
            ->assertOk()->assertJson(['reaction' => 'haha', 'count' => 2]);
        $this->deleteJson("/scenarios/{$scenario->id}/reactions")
            ->assertOk()->assertJson(['reaction' => null, 'count' => 1]);
        $this->get('/daily-challenge?tab=saved')->assertOk()->assertInertia(fn (Assert $page) => $page
            ->where('scenarios.data.0.viewer_reaction', null)
            ->where('scenarios.data.0.reactions_count', 1)
            ->where('scenarios.data.0.viewer_bookmarked', true));
    }

    public function test_guest_saved_library_has_no_private_bookmarks(): void
    {
        $this->withoutVite();
        $this->scenario('public-scenario');
        $this->get('/daily-challenge?tab=saved')->assertOk()->assertInertia(fn (Assert $page) => $page
            ->where('filters.tab', 'saved')->where('scenarios.total', 0));
    }
}
