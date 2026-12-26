<?php

namespace Tests\Feature\Auth;

use App\Mail\SignupVerificationCode;
use App\Models\User;
use App\Support\ApplicationPath;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Mail;
use Inertia\Testing\AssertableInertia as Assert;
use Tests\TestCase;

final class MemberHomeLandingTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->withoutVite();
    }

    public function test_normal_sign_in_after_an_abandoned_growth_visit_opens_the_actual_member_home(): void
    {
        $member = User::factory()->create(['onboarding_step' => 3]);
        $this->get(route('dashboard', ['growth' => 'overview']))->assertRedirect();
        $this->get(route('login'))->assertOk();
        $login = $this->post(route('login'), ['email' => $member->email, 'password' => 'password']);
        $login->assertRedirect(route('dashboard'));
        $this->get($login->headers->get('Location'))->assertOk()->assertInertia(fn (Assert $p) => $p->component('account/Dashboard'));
    }

    public function test_sign_in_from_a_protected_growth_deep_link_still_opens_the_requested_view(): void
    {
        $member = User::factory()->create(['onboarding_step' => 3]);
        $destination = route('dashboard', ['growth' => 'saved']);
        $guest = $this->get($destination)->assertRedirect(route('login', ['continue' => 'growth']));
        $this->get($guest->headers->get('Location'))->assertOk();
        $this->post(route('login'), ['email' => $member->email, 'password' => 'password'])->assertRedirect($destination);
        $this->get($destination)->assertOk()->assertInertia(fn (Assert $p) => $p->component('account/Growth'));
    }

    public function test_email_code_sign_in_from_the_normal_login_screen_also_opens_home(): void
    {
        Mail::fake();
        config(['transactional-mail.provider' => 'laravel']);
        $member = User::factory()->create(['onboarding_step' => 3]);
        $this->withSession(['url.intended' => route('dashboard', ['growth' => 'overview'])])->get(route('login'))->assertOk();
        $this->postJson(ApplicationPath::url('/api/auth/login-code'), ['email' => $member->email, 'mode' => 'otp'])->assertOk();
        $code = Mail::sent(SignupVerificationCode::class)->sole()->code;
        $login = $this->post(ApplicationPath::url('/login/verify-code'), ['code' => $code])->assertRedirect(route('dashboard'));
        $this->get($login->headers->get('Location'))->assertOk()->assertInertia(fn (Assert $p) => $p->component('account/Dashboard'));
    }

    public function test_an_intended_member_link_other_than_growth_is_not_discarded(): void
    {
        $member = User::factory()->create(['onboarding_step' => 3]);
        $target = route('dashboard', ['tab' => 'saved']);
        $guest = $this->get($target)->assertRedirect(route('login'));
        $this->get($guest->headers->get('Location'))->assertOk();
        $this->post(route('login'), ['email' => $member->email, 'password' => 'password'])->assertRedirect($target);
    }

    public function test_an_administrator_signs_in_to_the_admin_dashboard(): void
    {
        $admin = User::factory()->create(['is_admin' => true, 'onboarding_step' => 3]);
        $this->withSession(['url.intended' => route('dashboard', ['growth' => 'overview'])])
            ->post(route('admin.login.store'), ['email' => $admin->email, 'password' => 'password'])
            ->assertRedirect(route('admin.dashboard'));
    }

    public function test_incomplete_member_still_goes_through_the_onboarding_gate_after_login(): void
    {
        $member = User::factory()->create(['onboarding_step' => 2]);
        $this->get(route('login'))->assertOk();
        $login = $this->post(route('login'), ['email' => $member->email, 'password' => 'password'])->assertRedirect(route('dashboard'));
        $this->get($login->headers->get('Location'))->assertRedirect(route('join.profile'));
    }
}
