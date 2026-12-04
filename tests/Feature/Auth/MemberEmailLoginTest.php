<?php

namespace Tests\Feature\Auth;

use App\Mail\SignupVerificationCode;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Mail;
use Illuminate\Support\Facades\Http;
use Tests\TestCase;

final class MemberEmailLoginTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->withoutVite();
        config(['transactional-mail.provider' => 'laravel']);
        Mail::fake();
    }

    public function test_password_login_requires_a_real_code_and_cannot_be_bypassed(): void
    {
        $member = User::factory()->create(['onboarding_step' => 3]);
        $this->post('/login', ['email' => $member->email, 'password' => 'password'])->assertSessionHasErrors('email');
        $this->assertGuest();
        $this->postJson('/api/auth/login-code', ['email' => $member->email, 'mode' => 'password', 'password' => 'password'])->assertOk()->assertJsonMissingPath('development_code');
        $this->assertGuest();
        $code = Mail::sent(SignupVerificationCode::class)->sole()->code;
        $this->postJson('/api/auth/login-code/resend')->assertStatus(429);
        $this->postJson('/login/verify-code', ['code' => $code === '100000' ? '100001' : '100000'])->assertUnprocessable();
        $this->assertGuest();
        $this->post('/login/verify-code', ['code' => $code])->assertRedirect(route('dashboard'));
        $this->assertAuthenticatedAs($member);
        $this->assertNull(session('member_login_challenge'));
    }

    public function test_legacy_switch_cannot_disable_otp_or_restore_password_only_login(): void
    {
        config(['pmwaypoint.member_email_login' => false]);
        $member = User::factory()->create(['onboarding_step' => 3]);
        $this->get('/login')->assertOk();
        $this->post('/login', ['email' => $member->email, 'password' => 'password'])->assertSessionHasErrors('email');
        $this->assertGuest();
        $this->postJson('/api/auth/login-code', ['email' => $member->email, 'mode' => 'password', 'password' => 'password'])->assertOk();
        Mail::assertSent(SignupVerificationCode::class, fn ($mail) => $mail->hasTo($member->email) && $mail->login);
        $this->assertGuest();
        $this->postJson('/api/auth/login-code/cancel')->assertOk();
        $this->postJson('/api/auth/login-code', ['email' => $member->email, 'mode' => 'otp'])->assertOk();
        Mail::assertSentCount(2);
        $this->assertGuest();
        $code = Mail::sent(SignupVerificationCode::class)->last()->code;
        $this->post('/login/verify-code', ['code' => $code])->assertRedirect(route('dashboard'));
        $this->assertAuthenticatedAs($member);
    }

    public function test_local_password_login_requires_explicit_opt_in_and_no_email_code(): void
    {
        $this->app->instance('env', 'local');
        $member = User::factory()->create(['onboarding_step' => 3]);
        config(['pmwaypoint.local_password_login' => false]);
        $this->post('/login', ['email' => $member->email, 'password' => 'password'])->assertSessionHasErrors('email');
        $this->assertGuest();

        config(['pmwaypoint.local_password_login' => true]);
        $this->post('/login', ['email' => $member->email, 'password' => 'password'])->assertRedirect(route('dashboard'));
        $this->assertAuthenticatedAs($member);
        Mail::assertNothingSent();
    }

    public function test_local_password_login_flag_cannot_bypass_otp_in_production(): void
    {
        $this->app->instance('env', 'production');
        config(['pmwaypoint.local_password_login' => true]);
        $member = User::factory()->create();
        $this->post('/login', ['email' => $member->email, 'password' => 'password'])->assertSessionHasErrors('email');
        $this->assertGuest();
    }

    public function test_local_password_login_preserves_credentials_and_account_eligibility(): void
    {
        $this->app->instance('env', 'local');
        config(['pmwaypoint.local_password_login' => true]);
        $member = User::factory()->create();
        $admin = User::factory()->create(['is_admin' => true]);
        $unverified = User::factory()->unverified()->create();
        foreach ([[$member, 'wrong-password'], [$admin, 'password'], [$unverified, 'password']] as [$user, $password]) {
            $this->post('/login', ['email' => $user->email, 'password' => $password])->assertSessionHasErrors('email');
            $this->assertGuest();
        }
        Mail::assertNothingSent();
    }

    public function test_local_password_login_still_requires_configured_authenticator(): void
    {
        $this->app->instance('env', 'local');
        config(['pmwaypoint.local_password_login' => true]);
        $member = User::factory()->withTwoFactor()->create();
        $this->post('/login', ['email' => $member->email, 'password' => 'password'])->assertRedirect(route('two-factor.login'));
        $this->assertGuest();
        $this->assertEquals($member->id, session('login.id'));
        Mail::assertNothingSent();
    }

    public function test_both_methods_use_the_existing_e2a_transport(): void
    {
        config(['transactional-mail.provider' => 'e2a', 'transactional-mail.e2a.api_key' => 'test-key', 'transactional-mail.e2a.sender' => 'sender@example.invalid']);
        Http::fake(['https://api.e2a.dev/v1/agents/*/messages' => Http::response(['status' => 'sent'], 200)]);
        $member = User::factory()->create();
        foreach (['password', 'otp'] as $mode) {
            $this->postJson('/api/auth/login-code', ['email' => $member->email, 'mode' => $mode, 'password' => $mode === 'password' ? 'password' : ''])->assertOk();
            $this->assertTrue(session('member_login_challenge.delivered'));
            $this->assertGuest();
            $this->postJson('/api/auth/login-code/cancel')->assertOk();
        }
        Http::assertSentCount(2);
        Http::assertSent(fn ($request) => $request['to'] === [$member->email]
            && $request['subject'] === 'Your PMwaypoint login code'
            && preg_match('/Your verification code is [0-9]{6}/', $request['text']) === 1);
    }

    public function test_failed_passwordless_delivery_can_be_retried_without_allowing_an_unsent_code(): void
    {
        config(['transactional-mail.provider' => 'e2a', 'transactional-mail.e2a.api_key' => 'test-key', 'transactional-mail.e2a.sender' => 'sender@example.invalid']);
        Http::fake(['https://api.e2a.dev/v1/agents/*/messages' => Http::sequence()->push(['status' => 'review'], 202)->push(['status' => 'sent'], 200)]);
        $member = User::factory()->create(['onboarding_step' => 3]);
        $this->postJson('/api/auth/login-code', ['email' => $member->email, 'mode' => 'otp'])->assertOk();
        $challenge = session('member_login_challenge');
        $this->assertFalse($challenge['delivered']);
        $this->assertEquals($member->id, $challenge['user_id']);
        $first = Http::recorded()->first()[0];
        preg_match('/Your verification code is ([0-9]{6})/', $first['text'], $matches);
        $this->assertNotEmpty($matches[1] ?? null);
        $this->postJson('/login/verify-code', ['code' => $matches[1]])->assertUnprocessable();
        $this->assertGuest();
        $challenge['sent_at'] = time() - 61;
        $this->withSession(['member_login_challenge' => $challenge])->postJson('/api/auth/login-code/resend')->assertOk();
        $this->assertTrue(session('member_login_challenge.delivered'));
        $last = Http::recorded()->last()[0];
        preg_match('/Your verification code is ([0-9]{6})/', $last['text'], $matches);
        $this->assertNotEmpty($matches[1] ?? null);
        $this->post('/login/verify-code', ['code' => $matches[1]])->assertRedirect(route('dashboard'));
        $this->assertAuthenticatedAs($member);
        Http::assertSentCount(2);
    }

    public function test_failed_password_delivery_does_not_create_a_login_challenge(): void
    {
        config(['transactional-mail.provider' => 'e2a', 'transactional-mail.e2a.api_key' => 'test-key', 'transactional-mail.e2a.sender' => 'sender@example.invalid']);
        Http::fake(['https://api.e2a.dev/v1/agents/*/messages' => Http::response(['status' => 'review'], 202)]);
        $member = User::factory()->create();
        $this->postJson('/api/auth/login-code', ['email' => $member->email, 'mode' => 'password', 'password' => 'password'])->assertStatus(503);
        $this->assertNull(session('member_login_challenge'));
        $this->assertGuest();
    }

    public function test_invalid_credentials_do_not_disclose_account_eligibility(): void
    {
        $member = User::factory()->create();
        $message = 'Sign-in failed. Check your email and password, or use Forgot password.';
        foreach ([$member->email, 'unknown@example.test'] as $email) {
            $this->postJson('/api/auth/login-code', ['email' => $email, 'mode' => 'password', 'password' => 'wrong-password'])
                ->assertUnprocessable()->assertJsonPath('errors.login.0', $message);
            $this->assertGuest();
        }
        Mail::assertNothingSent();
    }

    public function test_passwordless_mode_does_not_authenticate_unverified_or_admin_accounts(): void
    {
        $admin = User::factory()->create(['is_admin' => true]);
        $unverified = User::factory()->unverified()->create();
        foreach ([$admin, $unverified] as $user) {
            $this->postJson('/api/auth/login-code', ['email' => $user->email, 'mode' => 'otp'])->assertOk();
            $this->assertGuest();
        }
        Mail::assertNothingSent();
    }

    public function test_passwordless_mode_still_requires_authenticator_when_configured(): void
    {
        $member = User::factory()->create(['two_factor_secret' => encrypt('test-secret'), 'two_factor_confirmed_at' => now()]);
        $this->postJson('/api/auth/login-code', ['email' => $member->email, 'mode' => 'otp'])->assertOk();
        $code = Mail::sent(SignupVerificationCode::class)->sole()->code;
        $this->post('/login/verify-code', ['code' => $code])->assertRedirect(route('two-factor.login'));
        $this->assertGuest();
        $this->assertEquals($member->id, session('login.id'));
    }

    public function test_expired_code_and_cancelled_code_are_rejected(): void
    {
        $member = User::factory()->create();
        $this->postJson('/api/auth/login-code', ['email' => $member->email, 'mode' => 'otp'])->assertOk();
        $code = Mail::sent(SignupVerificationCode::class)->sole()->code;
        $challenge = session('member_login_challenge');
        $challenge['expires_at'] = time() - 1;
        $this->withSession(['member_login_challenge' => $challenge])->postJson('/login/verify-code', ['code' => $code])->assertUnprocessable();
        $this->postJson('/api/auth/login-code/cancel')->assertOk();
        $this->postJson('/login/verify-code', ['code' => $code])->assertUnprocessable();
        $this->assertGuest();
    }
}
