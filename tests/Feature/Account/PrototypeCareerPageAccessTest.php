<?php

namespace Tests\Feature\Account;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Inertia\Testing\AssertableInertia as Assert;
use Tests\TestCase;

final class PrototypeCareerPageAccessTest extends TestCase
{
    use RefreshDatabase;

    public function test_guest_resume_entry_is_public_but_exposes_no_private_workspace_or_meter(): void
    {
        $this->withoutVite();
        foreach (['/ai-resume-assistant', '/ai-resume-assistant?view=builder', '/ai-resume-assistant?view=learn'] as $path) {
            $this->get($path)->assertOk()->assertInertia(fn (Assert $page) => $page
                ->component('public/AiResumeAssistant')->has('content.banner')
                ->missing('profile')->missing('draft')->missing('resumes')->missing('creditUsage')->etc());
        }
        foreach (['/dashboard/resume-assistant', '/membership?view=usage'] as $path) {
            $this->get($path)->assertRedirect(route('login'));
        }
    }

    public function test_signed_in_usage_is_resolved_from_the_current_account(): void
    {
        $this->withoutVite();
        $member = User::factory()->create(['onboarding_step' => 3]);
        $this->actingAs($member)->get('/membership?view=usage')->assertOk()
            ->assertInertia(fn (Assert $page) => $page->component('billing/PlanUsage')
                ->where('auth.user.id', $member->id)->has('creditUsage.remaining')
                ->has('usage')->has('periodStart')->has('periodEnd')->missing('profile')->etc());
    }
}
