<?php

namespace Tests\Feature\Navigation;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Inertia\Testing\AssertableInertia as Assert;
use Tests\TestCase;

final class GrowthMemberShellTest extends TestCase
{
    use RefreshDatabase;

    public function test_progressive_feed_skips_the_duplicate_shell_but_growth_receives_the_member_navigation(): void
    {
        $this->withoutVite();
        config(['community.progressive_dashboard_enabled' => true]);
        $member = User::factory()->create(['onboarding_step' => 3]);
        $this->actingAs($member);

        $this->get('/dashboard?growth=overview')->assertOk()->assertInertia(fn (Assert $p) => $p
            ->component('account/Growth')->where('memberShell.member.id', $member->id)
            ->has('memberShell.featureAccess'));

        // An explicit feed view wins even when an old client retains a growth query.
        $this->get('/dashboard?growth=overview&view=community')->assertOk()->assertInertia(fn (Assert $p) => $p
            ->component('account/Dashboard')->where('memberShell', null)->where('dashboard.member.id', $member->id));
    }

    public function test_guest_cannot_load_the_private_growth_page(): void
    {
        $this->get('/dashboard?growth=overview')->assertRedirect(route('login', ['continue' => 'growth']));
    }
}
