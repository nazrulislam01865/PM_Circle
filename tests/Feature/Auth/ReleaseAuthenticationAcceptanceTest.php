<?php

namespace Tests\Feature\Auth;

use App\Http\Responses\PrivateResetLinkResponse;
use App\Http\Responses\InvalidRecoveryLinkResponse;
use App\Mail\PasswordResetLink;
use App\Mail\ExistingAccountSignupReminder;
use App\Mail\SignupVerificationCode;
use App\Models\User;
use App\Support\ApplicationPath;
use App\Support\Legal\LegalPages;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Mail;
use Illuminate\Support\Facades\Http;
use Tests\TestCase;

final class ReleaseAuthenticationAcceptanceTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->withoutVite();
        config(['transactional-mail.provider' => 'laravel', 'pmwaypoint.signup_verification_mode' => 'email',
            'pmwaypoint.signup_mobile_verification' => false]);
        Mail::fake();
    }

    private function signupStepOne(string $email): string
    {
        $this->postJson(ApplicationPath::url('/api/auth/send-verification-code'), ['email' => $email])
            ->assertOk()->assertJsonMissingPath('development_code');
        $message = Mail::sent(SignupVerificationCode::class, fn ($m) => $m->hasTo($email))->last();
        $this->assertNotNull($message);
        return $message->code;
    }

    private function verifyAndBegin(string $email): void
    {
        $code = $this->signupStepOne($email);
        $this->postJson(ApplicationPath::url('/api/auth/verify-code'), ['email' => $email, 'code' => $code])
            ->assertOk()->assertJsonPath('verified', true);
        $this->post(route('join.email'), ['email' => $email])->assertRedirect(route('join.profile'));
    }

    private function personal(): array
    {
        $versions = LegalPages::acceptance();
        return ['first_name' => 'Release', 'last_name' => 'Check', 'gender' => 'Female',
            'date_of_birth' => '1999-01-02', 'company' => 'Example Builders', 'profession' => 'Project Manager', 'password' => 'Sample!Word38', 'password_confirmation' => 'Sample!Word38',
            'legal_acceptance' => true, 'terms_version' => $versions['terms'], 'privacy_version' => $versions['privacy']];
    }

    public function test_valid_staged_signup_creates_only_a_member_and_clears_verification_state(): void
    {
        $email = 'member-one@example.test';
        $this->verifyAndBegin($email);
        $this->assertDatabaseMissing('users', ['email' => $email]);
        $this->post(route('join.profile.save'), $this->personal())->assertRedirect(route('join.plan'))
            ->assertSessionMissing('signup_pending_email')->assertSessionMissing('signup_verified_email');
        $member = User::whereEmail($email)->sole();
        $this->assertAuthenticatedAs($member);
        $this->assertNotNull($member->email_verified_at);
        $this->assertFalse($member->is_admin);
        $this->assertNull($member->admin_role_id);
        $this->assertTrue(Hash::check('Sample!Word38', $member->password));
        $this->assertSame(1, $member->profile()->count());
    }

    public function test_required_registration_fields_and_invalid_email_are_rejected_without_creating_an_account(): void
    {
        $url = ApplicationPath::url('/api/auth/send-verification-code');
        foreach (['', 'not-an-email'] as $email) {
            $this->postJson($url, ['email' => $email])->assertUnprocessable()->assertJsonValidationErrors('email');
        }
        Mail::assertNothingSent();
        $email = 'missing-fields@example.test';
        $this->verifyAndBegin($email);
        $this->postJson(route('join.profile.save'), [])->assertUnprocessable()
            ->assertJsonValidationErrors(['first_name', 'last_name', 'gender', 'date_of_birth', 'company', 'profession', 'password', 'password_confirmation', 'legal_acceptance']);
        $this->assertDatabaseMissing('users', ['email' => $email]);
    }

    public function test_existing_signup_receives_private_reminder_and_public_flow_is_indistinguishable(): void
    {
        $existing = User::factory()->create(['email' => 'existing-member@example.test']);
        $unknown = 'not-yet-registered@example.test';
        $send = ApplicationPath::url('/api/auth/send-verification-code');
        $verify = ApplicationPath::url('/api/auth/verify-code');
        foreach ([$existing->email, $unknown] as $address) {
            $this->postJson(route('join.email'), ['email' => $address])->assertUnprocessable()
                ->assertJsonPath('errors.email.0', 'Verify this email address to continue.');
        }

        $response = $this->postJson($send, ['email' => strtoupper($existing->email)])->assertOk()->json();
        Mail::assertSent(ExistingAccountSignupReminder::class, fn ($mail) => $mail->hasTo($existing->email));
        Mail::assertNotSent(SignupVerificationCode::class);
        $this->assertFalse(session('signup_email_challenge.can_verify'));
        $this->postJson($send, ['email' => $existing->email])->assertStatus(429);
        // Even deliberately matching the server's decoy hash cannot verify it.
        $challenge = session('signup_email_challenge');
        $challenge['code_hash'] = hash_hmac('sha256', $existing->email.':123456', config('app.key'));
        $this->withSession(['signup_email_challenge' => $challenge])->postJson($verify, ['email' => $existing->email, 'code' => '123456'])
            ->assertUnprocessable()->assertJsonPath('message', 'Incorrect code. Please try again.')->assertSessionMissing('signup_verified_email');
        $this->postJson(route('join.email'), ['email' => $existing->email])->assertUnprocessable()
            ->assertJsonPath('errors.email.0', 'Verify this email address to continue.');
        $this->assertSame(1, User::whereEmail($existing->email)->count());

        $challenge['sent_at'] = time() - 61;
        $this->withSession(['signup_email_challenge' => $challenge])->postJson($send, ['email' => $unknown])
            ->assertOk()->assertExactJson($response);
        $this->assertSame(['message' => 'Check your inbox for instructions to continue.', 'expires_in' => 900, 'resend_in' => 60], $response);
        $this->assertTrue(session('signup_email_challenge.can_verify'));
        $this->postJson($send, ['email' => $unknown])->assertStatus(429);
        Mail::assertSent(SignupVerificationCode::class, fn ($m) => $m->hasTo($unknown));
        $this->assertGuest();
    }

    public function test_signup_requests_share_the_same_per_address_rate_limit(): void
    {
        $known = User::factory()->create()->email;
        $unknown = 'signup-rate-limit@example.test';
        $send = ApplicationPath::url('/api/auth/send-verification-code');
        foreach ([$known, $unknown] as $email) {
            for ($i = 0; $i < 3; $i++) {
                $this->withSession(['signup_email_challenge' => null])->postJson($send, ['email' => $email])->assertOk();
            }
            $this->withSession(['signup_email_challenge' => null])->postJson($send, ['email' => $email])
                ->assertStatus(429)->assertExactJson(['message' => 'Too many codes requested. Please try again later.']);
        }
        Mail::assertSent(ExistingAccountSignupReminder::class, 3);
        Mail::assertSent(SignupVerificationCode::class, 3);
    }

    public function test_address_registered_while_signup_is_in_progress_cannot_create_a_duplicate(): void
    {
        $email = 'concurrent-registration@example.test';
        $code = $this->signupStepOne($email);
        User::factory()->create(['email' => $email]);
        $this->postJson(ApplicationPath::url('/api/auth/verify-code'), ['email' => $email, 'code' => $code])->assertOk();
        $this->postJson(route('join.email'), ['email' => $email])->assertUnprocessable()->assertJsonValidationErrors('email');
        $this->assertSame(1, User::whereEmail($email)->count());
        $this->assertGuest();
    }

    public function test_fixed_local_mode_keeps_its_development_code_and_duplicate_guard(): void
    {
        config(['pmwaypoint.signup_verification_mode' => 'fixed']);
        $email = User::factory()->create()->email;
        $this->postJson(ApplicationPath::url('/api/auth/send-verification-code'), ['email' => $email])
            ->assertOk()->assertJsonPath('development_code', '123456');
        Mail::assertNothingSent();
        $this->postJson(ApplicationPath::url('/api/auth/verify-code'), ['email' => $email, 'code' => '123456'])->assertOk();
        $this->postJson(route('join.email'), ['email' => $email])->assertUnprocessable()->assertJsonValidationErrors('email');
        $this->assertGuest();
    }

    public function test_e2a_sends_the_correct_private_message_and_failed_delivery_never_verifies(): void
    {
        config(['transactional-mail.provider' => 'e2a', 'transactional-mail.e2a.api_key' => 'fixture-key',
            'transactional-mail.e2a.sender' => 'sender@example.invalid']);
        Http::preventStrayRequests();
        Http::fake(['https://api.e2a.dev/v1/agents/*/messages' => Http::sequence()
            ->push(['status' => 'sent'], 200)->push(['status' => 'sent'], 200)->push(['status' => 'review'], 202)]);
        $email = User::factory()->create()->email;
        $send = ApplicationPath::url('/api/auth/send-verification-code');
        $verify = ApplicationPath::url('/api/auth/verify-code');
        $response = $this->postJson($send, ['email' => $email])->assertOk()->json();
        $first = Http::recorded()->first()[0];
        $this->assertSame([$email], $first['to']);
        $this->assertStringContainsString('already belongs', $first['text']);
        $this->assertStringNotContainsString('Your verification code is', $first['text']);
        $challenge = session('signup_email_challenge');
        $challenge['sent_at'] = time() - 61;
        $new = 'e2a-new@example.test';
        $this->withSession(['signup_email_challenge' => $challenge])->postJson($send, ['email' => $new])->assertOk()->assertExactJson($response);
        preg_match('/Your verification code is ([0-9]{6})/', Http::recorded()->last()[0]['text'], $matches);
        $this->assertNotEmpty($matches[1]);
        $this->postJson($verify, ['email' => $new, 'code' => $matches[1]])->assertOk();
        $failed = 'e2a-failed@example.test';
        $this->postJson($send, ['email' => $failed])->assertOk()->assertExactJson($response);
        preg_match('/Your verification code is ([0-9]{6})/', Http::recorded()->last()[0]['text'], $failedMatches);
        $this->assertNotEmpty($failedMatches[1]);
        $this->assertFalse(session('signup_email_challenge.can_verify'));
        $this->postJson($verify, ['email' => $failed, 'code' => $failedMatches[1]])->assertUnprocessable()->assertSessionMissing('signup_verified_email');
        $this->assertGuest();
    }

    public function test_weak_password_or_mismatched_confirmation_never_creates_a_user(): void
    {
        $email = 'password-check@example.test';
        $this->verifyAndBegin($email);
        foreach ([['weak', 'weak'], ['Sample!Word38', 'Other!Word47']] as [$password, $confirmation]) {
            $this->postJson(route('join.profile.save'), array_replace($this->personal(), [
                'password' => $password, 'password_confirmation' => $confirmation,
            ]))->assertUnprocessable()->assertJsonValidationErrors('password');
        }
        $this->assertDatabaseMissing('users', ['email' => $email]);
    }

    public function test_signup_verification_is_bound_to_address_and_expires(): void
    {
        $email = 'expiry-check@example.test';
        $code = $this->signupStepOne($email);
        $url = ApplicationPath::url('/api/auth/verify-code');
        $this->postJson($url, ['email' => 'different@example.test', 'code' => $code])->assertUnprocessable();
        $challenge = session('signup_email_challenge');
        $challenge['expires_at'] = time() - 1;
        $this->withSession(['signup_email_challenge' => $challenge])->postJson($url, ['email' => $email, 'code' => $code])
            ->assertUnprocessable()->assertSessionMissing('signup_verified_email');
        $this->assertGuest();
    }

    public function test_reset_request_shows_same_acknowledgement_for_known_unknown_and_throttled_email(): void
    {
        $member = User::factory()->create();
        foreach ([$member->email, 'not-registered@example.test', $member->email] as $email) {
            $this->postJson(route('password.email'), ['email' => $email])->assertOk()
                ->assertExactJson(['message' => PrivateResetLinkResponse::MESSAGE]);
        }
        $this->from(route('password.request'))->post(route('password.email'), ['email' => 'another-unknown@example.test'])
            ->assertRedirect(route('password.request'))->assertSessionHas('status', PrivateResetLinkResponse::MESSAGE);
        Mail::assertSent(PasswordResetLink::class, 1);
    }

    private function requestReset(User $member): string
    {
        $this->postJson(route('password.email'), ['email' => $member->email])->assertOk();
        $mail = Mail::sent(PasswordResetLink::class, fn ($m) => $m->hasTo($member->email))->sole();
        $url = parse_url($mail->resetUrl);
        $this->assertSame(parse_url(config('app.url'), PHP_URL_HOST), $url['host']);
        return basename($url['path']);
    }

    private function resetData(User $member, string $token, string $password): array
    {
        return ['email' => $member->email, 'token' => $token, 'password' => $password, 'password_confirmation' => $password];
    }

    public function test_valid_password_reset_works_once_and_only_the_new_password_signs_in(): void
    {
        $member = User::factory()->create(['onboarding_step' => 3]);
        $token = $this->requestReset($member);
        $this->postJson(route('password.update'), $this->resetData($member, $token, 'New!Pass831'))->assertSuccessful();
        $this->assertTrue(Hash::check('New!Pass831', $member->fresh()->password));
        $this->postJson(route('password.update'), $this->resetData($member, $token, 'Other!Pass832'))->assertUnprocessable();
        $this->postJson(route('login'), ['email' => $member->email, 'password' => 'password'])->assertUnprocessable();
        $this->assertGuest();
        $this->post(route('login'), ['email' => $member->email, 'password' => 'New!Pass831'])->assertRedirect(route('dashboard'));
        $this->assertAuthenticatedAs($member);
    }

    public function test_expired_reset_does_not_change_password_and_link_page_does_not_send_referrers(): void
    {
        $member = User::factory()->create();
        $token = $this->requestReset($member);
        $page = $this->get(route('password.reset', ['token' => $token, 'email' => $member->email]));
        $page->assertOk()->assertHeader('Referrer-Policy', 'no-referrer');
        $this->assertStringContainsString('no-store', $page->headers->get('Cache-Control'));
        $this->travel((int) config('auth.passwords.users.expire') + 1)->minutes();
        $this->postJson(route('password.update'), $this->resetData($member, $token, 'New!Pass831'))
            ->assertUnprocessable()->assertJsonPath('errors.email.0', InvalidRecoveryLinkResponse::MESSAGE);
        $this->postJson(route('password.update'), array_replace($this->resetData($member, $token, 'New!Pass831'), [
            'email' => 'unregistered@example.test',
        ]))->assertUnprocessable()->assertJsonPath('errors.email.0', InvalidRecoveryLinkResponse::MESSAGE);
        $this->assertTrue(Hash::check('password', $member->fresh()->password));
        $this->assertGuest();
    }

    public function test_guest_dashboard_redirects_and_ordinary_login_does_not_publish_auth_tokens(): void
    {
        $this->get(route('dashboard'))->assertRedirect(route('login'));
        $this->assertGuest();
        $member = User::factory()->create(['onboarding_step' => 3]);
        $response = $this->post(route('login'), ['email' => $member->email, 'password' => 'password']);
        $response->assertRedirect(route('dashboard'));
        $this->assertNull(parse_url($response->headers->get('Location'), PHP_URL_QUERY));
        $this->assertNull(parse_url($response->headers->get('Location'), PHP_URL_FRAGMENT));
    }

    public function test_https_session_cookie_flags_in_a_production_like_configuration(): void
    {
        config(['session.secure' => true, 'session.http_only' => true, 'session.same_site' => 'lax']);
        $response = $this->get(route('login'));
        $response->assertOk();
        $cookie = $response->getCookie(config('session.cookie'), false);
        $this->assertNotNull($cookie);
        $this->assertTrue($cookie->isSecure());
        $this->assertTrue($cookie->isHttpOnly());
        $this->assertSame('lax', $cookie->getSameSite());
    }

    public function test_idle_database_session_expires_without_logout_or_cookie_removal(): void
    {
        config(['session.driver' => 'database', 'session.lifetime' => 2]);
        $member = User::factory()->create(['onboarding_step' => 3]);
        $login = $this->post(route('login'), ['email' => $member->email, 'password' => 'password']);
        $login->assertRedirect(route('dashboard'));
        $cookieName = config('session.cookie');
        $encoded = $login->getCookie($cookieName, false)->getValue();
        $sessionId = DB::table('sessions')->where('user_id', $member->id)->value('id');
        $this->assertNotNull($sessionId);
        // Use the original encrypted cookie, without any actingAs shortcut.
        app('session')->forgetDrivers();
        app()->forgetInstance('session.store');
        Auth::forgetGuards();
        $this->withUnencryptedCookie($cookieName, $encoded)->get(route('join.complete'))->assertRedirect(route('dashboard'));
        DB::table('sessions')->where('id', $sessionId)->update(['last_activity' => now()->subMinutes(3)->timestamp]);
        app('session')->forgetDrivers();
        app()->forgetInstance('session.store');
        Auth::forgetGuards();
        $this->get(route('dashboard'))->assertRedirect(route('login'));
        $this->assertGuest();
    }
}
