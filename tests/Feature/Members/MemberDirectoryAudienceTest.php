<?php

namespace Tests\Feature\Members;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

final class MemberDirectoryAudienceTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->withoutVite();
        config(['pmwaypoint.email_verification_required' => true]);
    }

    private function member(string $visibility, array $fields = [], array $attributes = []): User
    {
        $member = User::factory()->create(array_merge(['onboarding_step' => 3], $attributes));
        $member->profile()->create(array_merge(['visibility' => $visibility], $fields));

        return $member;
    }

    public function test_directory_search_and_filters_respect_the_viewers_profile_audience(): void
    {
        $public = $this->member('public');
        $community = $this->member('members_only', [
            'role' => 'Project Coordinator', 'industry' => 'Engineering',
            'city' => 'Dhaka', 'country' => 'Bangladesh',
        ], ['name' => 'Community Directory Example']);
        $private = $this->member('private', ['role' => 'Private Directory Role']);
        $this->member('members_only', ['role' => 'Inactive Directory Role'], ['status' => 'inactive']);
        $this->member('members_only', ['role' => 'Unverified Directory Role'], ['email_verified_at' => null]);
        $this->member('members_only', ['role' => 'Admin Directory Role'], ['is_admin' => true]);
        $viewer = User::factory()->create(['onboarding_step' => 3]);

        $this->get('/members')->assertOk()->assertInertia(fn ($page) => $page
            ->where('members.total', 1)->where('members.data.0.id', $public->id)
            ->where('filterOptions.roles', [])->where('filterOptions.industries', [])->where('filterOptions.locations', []));
        $this->get('/members?search=Community+Directory+Example')->assertOk()
            ->assertInertia(fn ($page) => $page->where('members.total', 0));
        $this->get('/members/'.$community->id)->assertNotFound();

        $this->actingAs($viewer)->get('/members')->assertOk()->assertInertia(fn ($page) => $page
            ->where('members.total', 2)->where('filterOptions.roles', ['Project Coordinator'])
            ->where('filterOptions.industries', ['Engineering'])->where('filterOptions.locations.0.value', 'Dhaka|Bangladesh'));
        $this->get('/members?'.http_build_query([
            'search' => 'Community Directory Example', 'role' => 'Project Coordinator',
            'industry' => 'Engineering', 'location' => 'Dhaka|Bangladesh',
        ]))->assertOk()->assertInertia(fn ($page) => $page
            ->where('members.total', 1)->where('members.data.0.id', $community->id));
        $this->get('/members/'.$community->id)->assertOk();
        $this->get('/members/'.$private->id)->assertNotFound();

        $community->profile()->update(['field_visibility' => [
            'full_name' => 'private', 'current_job_title' => 'private', 'industry' => 'private',
            'city' => 'private', 'country' => 'private',
        ]]);
        $this->get('/members?sort=recent')->assertOk()->assertInertia(fn ($page) => $page
            ->where('members.total', 2)->where('members.data.0.id', $community->id)
            ->where('members.data.0.name', 'PMwaypoint member')->where('members.data.0.profile.role', null)
            ->where('filterOptions.roles', [])->where('filterOptions.industries', [])->where('filterOptions.locations', []));
        foreach (['search=Community+Directory+Example', 'search=Project+Coordinator', 'role=Project+Coordinator', 'industry=Engineering', 'location=Dhaka%7CBangladesh'] as $filter) {
            $this->get('/members?'.$filter)->assertOk()->assertInertia(fn ($page) => $page->where('members.total', 0));
        }
    }

    public function test_following_a_visible_community_profile_preserves_privacy(): void
    {
        $viewer = User::factory()->create(['onboarding_step' => 3]);
        $community = $this->member('members_only');
        $private = $this->member('private');

        $this->actingAs($viewer)->postJson('/members/'.$community->id.'/follow')->assertOk()->assertJsonPath('following', true);
        $this->get('/members?tab=following')->assertOk()->assertInertia(fn ($page) => $page
            ->where('members.total', 1)->where('members.data.0.id', $community->id));
        $this->postJson('/members/'.$private->id.'/follow')->assertNotFound();
        $community->profile()->update(['visibility' => 'private']);
        $this->get('/members?tab=following')->assertOk()->assertInertia(fn ($page) => $page->where('members.total', 0));
        $this->postJson('/members/'.$community->id.'/follow')->assertNotFound();
    }
}
