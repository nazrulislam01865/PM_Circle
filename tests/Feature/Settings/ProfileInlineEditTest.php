<?php

namespace Tests\Feature\Settings;

use App\Domain\Identity\Services\MemberProfileOverview;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

final class ProfileInlineEditTest extends TestCase
{
    use RefreshDatabase;

    public function test_inline_research_saves_data_and_visibility_without_replacing_other_sections(): void
    {
        $member = User::factory()->create(['onboarding_step' => 3]);
        $member->profile()->create([
            'visibility' => 'public',
            'skills' => ['PHP'],
            'languages' => ['Bangla'],
            'field_visibility' => ['professional_summary' => 'private', 'research_work' => 'private'],
            'editor_details' => ['records' => [
                'research' => [['title' => 'Previous research', 'location' => 'Dhaka']],
                'skill_groups' => [['category' => 'Engineering', 'skills' => 'PHP']],
                'awards' => [['name' => 'Existing award']],
            ]],
        ]);
        $experience = $member->experiences()->create([
            'job_title' => 'Engineer', 'organization' => 'Example', 'start_date' => '2024-01',
        ]);
        $payload = [
            'tab' => 'overview',
            'field_visibility' => ['research_work' => 'community'],
            'editor_details' => ['resume_aligned' => true, 'records' => ['research' => [[
                'title' => 'New research', 'location' => 'Dhaka', 'description' => 'Research findings',
                'publication_url' => 'https://example.org/research',
            ]]]],
        ];
        $this->actingAs($member)->patch(route('profile.update'), $payload)
            ->assertSessionHasNoErrors()->assertRedirect(route('profile.edit', ['tab' => 'overview']));
        $profile = $member->fresh()->profile;
        $this->assertSame('New research', $profile->editor_details['records']['research'][0]['title']);
        $this->assertSame('https://example.org/research', $profile->editor_details['records']['research'][0]['publication_url']);
        $this->assertSame('Existing award', $profile->editor_details['records']['awards'][0]['name']);
        $this->assertSame(['PHP'], $profile->skills);
        $this->assertSame(['Bangla'], $profile->languages);
        $this->assertSame('Engineer', $experience->fresh()->job_title);
        $this->assertSame('private', $profile->field_visibility['professional_summary']);
        $this->assertSame('community', $profile->field_visibility['research_work']);
        $this->get(route('profile.edit', ['tab' => 'overview']))->assertInertia(fn ($page) => $page
            ->where('profileData.field_visibility.research_work', 'community')
            ->where('profileData.editor_details.records.research.0.publication_url', 'https://example.org/research'));
        $projection = app(MemberProfileOverview::class);
        $guest = $projection->forMember($member, $profile, null);
        $this->assertArrayNotHasKey('research', $guest['profile']['editor_details']['records'] ?? []);
        $viewer = User::factory()->create(['onboarding_step' => 3]);
        $community = $projection->forMember($member, $profile, $viewer);
        $this->assertSame('https://example.org/research', $community['profile']['editor_details']['records']['research'][0]['publication_url']);
    }

    public function test_inline_privacy_only_and_summary_updates_preserve_other_preferences(): void
    {
        $member = User::factory()->create(['onboarding_step' => 3]);
        $member->profile()->create(['visibility' => 'members_only', 'field_visibility' => ['core_skills' => 'private']]);
        $this->actingAs($member)->patch(route('profile.update'), [
            'tab' => 'overview', 'about' => 'Updated summary', 'field_visibility' => ['professional_summary' => 'public'],
        ])->assertSessionHasNoErrors()->assertRedirect(route('profile.edit', ['tab' => 'overview']));
        $profile = $member->fresh()->profile;
        $this->assertSame('Updated summary', $profile->about);
        $this->assertSame('private', $profile->field_visibility['core_skills']);
        $this->assertSame('members_only', $profile->visibility);
        $this->patch(route('profile.update'), ['tab' => 'overview', 'field_visibility' => ['professional_summary' => 'private']])
            ->assertSessionHasNoErrors();
        $this->assertSame('private', $profile->fresh()->field_visibility['professional_summary']);
    }

    public function test_basic_inline_save_does_not_require_collection_payload(): void
    {
        $member = User::factory()->create(['onboarding_step' => 3]);
        $member->profile()->create(['editor_details' => ['records' => ['research' => [['title' => 'Keep research']]]]]);
        $this->actingAs($member)->patch(route('profile.update'), [
            'tab' => 'overview', 'name' => 'Updated name', 'headline' => 'Delivery lead',
            'phone' => '+880 1712 345678', 'editor_details' => ['resume_aligned' => true, 'portfolio' => 'Portfolio'],
        ])->assertSessionHasNoErrors()->assertRedirect(route('profile.edit', ['tab' => 'overview']));
        $member->refresh();
        $this->assertSame('Updated name', $member->name);
        $this->assertSame('Delivery lead', $member->profile->headline);
        $this->assertSame('Portfolio', $member->profile->editor_details['portfolio']);
        $this->assertSame('Keep research', $member->profile->editor_details['records']['research'][0]['title']);
    }

    public function test_inline_invalid_url_or_visibility_does_not_save(): void
    {
        $member = User::factory()->create(['onboarding_step' => 3]);
        $member->profile()->create(['field_visibility' => ['research_work' => 'private']]);
        $this->actingAs($member)->patch(route('profile.update'), [
            'tab' => 'overview', 'field_visibility' => ['research_work' => 'anyone', 'unknown' => 'public'],
            'editor_details' => ['resume_aligned' => true, 'records' => ['research' => [[
                'title' => 'Research', 'publication_url' => 'javascript:alert(1)',
            ]]]],
        ])->assertSessionHasErrors(['field_visibility', 'field_visibility.research_work', 'editor_details.records.research.0.publication_url']);
        $this->assertSame('private', $member->fresh()->profile->field_visibility['research_work']);
    }

    public function test_inline_update_and_removal_reject_foreign_records(): void
    {
        $member = User::factory()->create(['onboarding_step' => 3]);
        $other = User::factory()->create(['onboarding_step' => 3]);
        $foreign = $other->experiences()->create(['job_title' => 'Private', 'organization' => 'Other', 'start_date' => '2024-01']);
        $this->actingAs($member)->patch(route('profile.update'), [
            'tab' => 'overview', 'editor_details' => ['resume_aligned' => true, 'records' => ['experiences' => [[
                'id' => $foreign->id, 'job_title' => 'Changed', 'organization' => 'Changed',
            ]]]],
        ])->assertNotFound();
        $this->patch(route('profile.update'), [
            'tab' => 'overview', 'editor_details' => ['resume_aligned' => true, 'records' => ['experiences' => []]],
            'removed_entries' => ['experiences' => [$foreign->id]],
        ])->assertNotFound();
        $this->assertSame('Private', $foreign->fresh()->job_title);
    }

    public function test_inline_relational_save_and_remove_updates_only_the_selected_collection(): void
    {
        $member = User::factory()->create(['onboarding_step' => 3]);
        $member->profile()->create(['editor_details' => ['records' => ['research' => [['title' => 'Keep research']]]]]);
        $payload = ['tab' => 'overview', 'editor_details' => ['resume_aligned' => true, 'records' => ['projects' => [[
            'title' => 'New project', 'scope' => 'Project scope', 'period' => '2025',
        ]]]]];
        $this->actingAs($member)->patch(route('profile.update'), $payload)->assertSessionHasNoErrors();
        $project = $member->profileProjects()->firstOrFail();
        $payload['editor_details']['records']['projects'][0]['id'] = $project->id;
        $payload['editor_details']['records']['projects'][0]['title'] = 'Updated project';
        $this->patch(route('profile.update'), $payload)->assertSessionHasNoErrors();
        $this->assertSame(1, $member->profileProjects()->count());
        $this->assertSame('Updated project', $project->fresh()->title);
        $payload['editor_details']['records']['projects'] = [];
        $payload['removed_entries'] = ['projects' => [$project->id]];
        $this->patch(route('profile.update'), $payload)->assertSessionHasNoErrors();
        $this->assertSame(0, $member->profileProjects()->count());
        $this->assertSame('Keep research', $member->fresh()->profile->editor_details['records']['research'][0]['title']);
    }
}
