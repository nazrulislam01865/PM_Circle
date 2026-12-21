<?php

namespace Tests\Feature\Account;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Inertia\Testing\AssertableInertia as Assert;
use Tests\TestCase;

final class PrototypePolicyAccessTest extends TestCase
{
    use RefreshDatabase;

    public function test_all_seven_public_entries_are_readable_without_private_support_data(): void
    {
        $this->withoutVite();
        foreach ([
            '/terms?view=policies' => 'public/Terms',
            '/terms' => 'public/Terms',
            '/privacy' => 'public/Privacy',
            '/refund-policy' => 'public/PolicyNotice',
            '/terms?view=browser-data' => 'public/Terms',
            '/how-to-purchase' => 'public/HowToPurchase',
            '/contact?view=support' => 'public/Support',
        ] as $path => $component) {
            $this->get($path)->assertOk()->assertInertia(fn (Assert $page) => $page
                ->component($component)->where('auth.user', null)->missing('ticket')->missing('tickets'));
        }
        $this->get('/help-center/contact')->assertRedirect(route('login'));
    }

    public function test_member_can_open_authenticated_intake_and_keep_a_direct_guide_link(): void
    {
        $this->withoutVite();
        $member = User::factory()->create(['onboarding_step' => 3, 'email_verified_at' => now()]);
        $this->actingAs($member)->get('/help-center/contact')
            ->assertOk()->assertInertia(fn (Assert $page) => $page->component('support/ContactSupport')->has('topics'));
        $this->get('/help-center?guide=account%2Fedit-profile')
            ->assertRedirect(route('support.guides', ['guide' => 'account/edit-profile']));
        $this->get('/help-center?guide=https%3A%2F%2Fexample.invalid')
            ->assertRedirect(route('support.guides'));
    }

    public function test_policy_hub_does_not_override_pinned_document_lookup_or_accept_invalid_versions(): void
    {
        $this->withoutVite();
        $this->get('/terms?view=policies&version=not-a-version')->assertNotFound();
        $this->get('/terms?view=browser-data&version=legal-999999')->assertNotFound();
        $this->get('/terms')->assertInertia(fn (Assert $page) => $page
            ->component('public/Terms')->has('legalPage.content.sections')->has('legalPage.content.toc_title'));
    }
}
