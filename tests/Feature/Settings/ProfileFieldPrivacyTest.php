<?php

namespace Tests\Feature\Settings;

use App\Domain\Identity\Services\ProfileFieldPrivacy;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

final class ProfileFieldPrivacyTest extends TestCase
{
    use RefreshDatabase;

    public function test_only_the_signed_in_member_can_save_their_field_settings(): void
    {
        $member = User::factory()->create(['onboarding_step' => 3]);
        $other = User::factory()->create(['onboarding_step' => 3]);
        $member->profile()->create(['visibility' => 'public']);
        $other->profile()->create(['visibility' => 'public']);

        $choices = array_fill_keys(ProfileFieldPrivacy::keys(), 'community');
        $choices['full_name'] = 'private';
        $choices['professional_headline'] = 'public';

        $this->actingAs($member)->patch(route('profile.update'), [
            'tab' => 'privacy', 'field_visibility' => $choices,
        ])->assertSessionHasNoErrors()->assertRedirect(route('profile.edit', ['tab' => 'privacy']));

        $this->assertEqualsCanonicalizing($choices, $member->profile->fresh()->field_visibility);
        $this->assertNull($other->profile->fresh()->field_visibility);
    }

    public function test_invalid_audience_and_missing_fields_are_rejected(): void
    {
        $member = User::factory()->create(['onboarding_step' => 3]);
        $member->profile()->create(['visibility' => 'public']);
        $this->actingAs($member)->patch(route('profile.update'), [
            'tab' => 'privacy', 'field_visibility' => ['full_name' => 'anyone'],
        ])->assertSessionHasErrors(['field_visibility', 'field_visibility.full_name']);
    }

    public function test_public_member_profile_respects_field_choices_without_additional_queries(): void
    {
        $owner = User::factory()->create(['onboarding_step' => 3, 'name' => 'Visible Name']);
        $owner->profile()->create([
            'visibility' => 'public', 'headline' => 'Secret headline', 'role' => 'Manager',
            'field_visibility' => ['full_name' => 'private', 'professional_headline' => 'private', 'current_job_title' => 'public'],
        ]);
        $this->get(route('members.show', ['member' => $owner->id]))
            ->assertOk()->assertInertia(fn ($page) => $page
                ->where('member.name', 'PMWaypoint member')
                ->where('member.profile.headline', null)
                ->where('member.profile.role', 'Manager'));
    }

    public function test_community_only_fields_are_visible_to_signed_in_members_but_not_visitors(): void
    {
        $owner = User::factory()->create(['onboarding_step' => 3]);
        $owner->profile()->create([
            'visibility' => 'public', 'headline' => 'Member headline',
            'field_visibility' => ['professional_headline' => 'community'],
        ]);
        $this->get(route('members.show', ['member' => $owner->id]))
            ->assertOk()->assertInertia(fn ($page) => $page->where('member.profile.headline', null));
        $viewer = User::factory()->create(['onboarding_step' => 3]);
        $this->actingAs($viewer)->get(route('members.show', ['member' => $owner->id]))
            ->assertOk()->assertInertia(fn ($page) => $page->where('member.profile.headline', 'Member headline'));
    }
    public function test_saved_privacy_controls_profile_audience_and_photo_and_delivery_fields(): void
    {
        $owner = User::factory()->create(['onboarding_step' => 3]);
        $viewer = User::factory()->create(['onboarding_step' => 3]);
        $owner->profile()->create([
            'visibility' => 'public', 'avatar_path' => '/demo/avatar.png', 'cover_photo_path' => '/demo/cover.png',
            'editor_details' => ['delivery_methods' => 'Hybrid'],
        ]);
        $choices = array_fill_keys(ProfileFieldPrivacy::keys(), 'public');
        $choices['profile_photo_url'] = 'private';
        $choices['cover_photo_url'] = 'community';
        $choices['delivery_methods'] = 'private';
        $this->actingAs($owner)->patch(route('profile.update'), [
            'tab' => 'privacy', 'visibility' => 'public', 'field_visibility' => $choices,
        ])->assertSessionHasNoErrors();
        $this->get(route('profile.edit', ['tab' => 'privacy']))->assertInertia(fn ($page) => $page
            ->where('profileData.field_visibility.profile_photo_url', 'private')
            ->where('profileData.field_visibility.cover_photo_url', 'community'));
        $this->app['auth']->guard()->logout();
        $url = route('members.show', ['member' => $owner->id]);
        $this->get($url)->assertOk()->assertInertia(fn ($page) => $page
            ->where('overview.profile.avatar_path', null)->where('overview.profile.cover_photo_path', null)
            ->missing('overview.profile.editor_details.delivery_methods'));
        $this->actingAs($viewer)->get($url)->assertOk()->assertInertia(fn ($page) => $page
            ->where('overview.profile.avatar_path', null)->where('overview.profile.cover_photo_path', '/demo/cover.png')
            ->missing('overview.profile.editor_details.delivery_methods'));
        $this->actingAs($owner)->patch(route('profile.update'), [
            'tab' => 'privacy', 'visibility' => 'private', 'field_visibility' => $choices,
        ])->assertSessionHasNoErrors();
        $this->actingAs($viewer)->get($url)->assertNotFound();
    }

    public function test_private_directory_fields_do_not_leak_through_search_or_filter_options(): void
    {
        $owner = User::factory()->create(['onboarding_step' => 3, 'name' => 'HiddenDirectoryName']);
        $owner->profile()->create([
            'visibility' => 'public', 'role' => 'HiddenRole', 'industry' => 'HiddenIndustry',
            'city' => 'HiddenCity', 'country' => 'HiddenCountry',
            'field_visibility' => array_fill_keys(['full_name', 'current_job_title', 'industry', 'city', 'country'], 'private'),
        ]);
        $this->get(route('members.index'))->assertOk()->assertInertia(fn ($page) => $page
            ->where('filterOptions.roles', [])->where('filterOptions.industries', [])->where('filterOptions.locations', []));
        foreach ([['search' => 'HiddenDirectoryName'], ['search' => 'HiddenRole'], ['role' => 'HiddenRole'],
            ['industry' => 'HiddenIndustry'], ['location' => 'HiddenCity|HiddenCountry']] as $filter) {
            $this->get(route('members.index', $filter))->assertOk()->assertInertia(fn ($page) => $page->where('members.total', 0));
        }
        $owner->profile()->update(['field_visibility' => ['current_job_title' => 'community']]);
        $this->get(route('members.index', ['role' => 'HiddenRole']))->assertOk()->assertInertia(fn ($page) => $page->where('members.total', 0));
        $viewer = User::factory()->create(['onboarding_step' => 3]);
        $this->actingAs($viewer)->get(route('members.index', ['role' => 'HiddenRole']))->assertOk()->assertInertia(fn ($page) => $page
            ->where('members.total', 1)->where('filterOptions.roles.0', 'HiddenRole'));
    }
}
