<?php

namespace Tests\Feature\Auth;

use App\Domain\Billing\Queries\CurrentMemberPlan;
use App\Models\User;
use App\Support\GoogleMemberAuth as Google;
use App\Support\Legal\LegalPages;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Mail;
use Inertia\Testing\AssertableInertia as Assert;
use Tests\TestCase;

final class GoogleMemberAuthTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->withoutVite();
        Mail::fake();
        Http::preventStrayRequests();
        config([
            'app.url' => 'https://pmwaypoint.example', 'google-auth.enabled' => true,
            'google-auth.client_id' => 'qa-client.example', 'google-auth.client_secret' => 'qa-only-fake',
            'pmwaypoint.signup_verification_mode' => 'email', 'pmwaypoint.signup_mobile_verification' => false,
            'pmwaypoint.release_stage' => 'free',
        ]);
    }

    private function fakeProvider(string $email = 'test-google@gmail.com', string $subject = 'google-test-id', mixed $verified = true, ?string $domain = null): void
    {
        Http::swap(new \Illuminate\Http\Client\Factory);
        Http::preventStrayRequests();
        Http::fake([
            Google::TOKEN_URL => Http::response(['access_token' => 'fake-ephemeral-token', 'token_type' => 'Bearer', 'refresh_token' => 'not-stored']),
            Google::USERINFO_URL => Http::response(['sub' => $subject, 'email' => $email, 'email_verified' => $verified, ...($domain ? ['hd' => $domain] : [])]),
        ]);
    }

    private function authorization(string $intent = 'login', bool $link = false): array
    {
        $response = $link ? $this->post(route('google.link')) : $this->get(route('google.start', ['intent' => $intent]));
        $response->assertRedirect()->assertHeader('Referrer-Policy', 'no-referrer');
        $location = $response->headers->get('Location');
        $this->assertStringStartsWith(Google::AUTHORIZATION_URL.'?', $location);
        parse_str(parse_url($location, PHP_URL_QUERY), $query);
        $this->assertSame('S256', $query['code_challenge_method']);
        $this->assertSame('openid email profile', $query['scope']);
        $this->assertSame('code', $query['response_type']);
        $this->assertSame('https://pmwaypoint.example'.route('google.callback', [], false), $query['redirect_uri']);
        $this->assertArrayNotHasKey('client_secret', $query);
        $flow = session(Google::FLOW);
        $this->assertSame($query['state'], $flow['state']);
        $this->assertSame(rtrim(strtr(base64_encode(hash('sha256', $flow['verifier'], true)), '+/', '-_'), '='), $query['code_challenge']);
        return $flow;
    }

    private function googleCallback(array $flow, array $extra = [])
    {
        return $this->get(route('google.callback', array_replace(['state' => $flow['state'], 'code' => 'fixture-authorization-code'], $extra)));
    }

    private function eligibleUser(array $attributes = []): User
    {
        return User::factory()->create(array_replace(['email' => 'test-google@gmail.com', 'onboarding_step' => 3, 'is_admin' => false], $attributes));
    }

    public function test_disabled_or_unconfigured_google_is_inert(): void
    {
        config(['google-auth.enabled' => false]);
        $this->get(route('google.start'))->assertRedirect(route('login'))->assertSessionHas('google_auth_error');
        $this->get(route('register'))->assertInertia(fn (Assert $page) => $page->where('googleAuthEnabled', false));
        config(['google-auth.enabled' => true, 'google-auth.client_secret' => null]);
        $this->get(route('login'))->assertInertia(fn (Assert $page) => $page->where('googleAuthEnabled', false));
        Http::assertNothingSent();
    }

    public function test_provider_scope_state_pkce_and_callback_replay_are_bounded(): void
    {
        $this->fakeProvider();
        $flow = $this->authorization('register');
        $this->googleCallback($flow, ['state' => Google::random()])->assertRedirect(route('register'))->assertSessionMissing(Google::FLOW);
        $this->googleCallback($flow)->assertRedirect(route('login'));
        Http::assertNothingSent();
        $flow = $this->authorization();
        $this->withSession([Google::FLOW => array_replace($flow, ['expires_at' => time() - 1])]);
        $this->googleCallback($flow)->assertRedirect(route('login'))->assertSessionMissing(Google::FLOW);
        Http::assertNothingSent();
        $flow = $this->authorization();
        $this->googleCallback($flow, ['error' => 'access_denied'])->assertRedirect(route('login'))->assertSessionMissing(Google::FLOW);
        Http::assertNothingSent();
    }

    public function test_new_google_member_uses_legal_profile_and_free_plan_flow(): void
    {
        $this->fakeProvider();
        $flow = $this->authorization('register');
        $this->googleCallback($flow)->assertRedirect(route('join.profile'))->assertSessionMissing(Google::FLOW)
            ->assertSessionHas(Google::SIGNUP.'.subject', 'google-test-id');
        Http::assertSent(fn ($request) => $request->url() === Google::TOKEN_URL && $request['code_verifier'] === $flow['verifier'] && $request['redirect_uri'] === Google::callbackUrl());
        Http::assertSent(fn ($request) => $request->url() === Google::USERINFO_URL && $request->hasHeader('Authorization', 'Bearer fake-ephemeral-token'));
        $this->assertStringNotContainsString('fake-ephemeral-token', serialize(session()->all()));
        $this->assertStringNotContainsString('not-stored', serialize(session()->all()));
        $this->assertGuest();
        $this->assertDatabaseMissing('users', ['email' => 'test-google@gmail.com']);
        $this->get(route('join.profile'))->assertInertia(fn (Assert $page) => $page->where('googleSignup', true)->where('emailVerified', true));
        $this->postJson(route('join.profile.save'), [])->assertUnprocessable()->assertJsonValidationErrors(['first_name', 'last_name', 'legal_acceptance']);
        $legal = LegalPages::acceptance();
        $this->post(route('join.profile.save'), ['first_name' => 'Google', 'last_name' => 'Member', 'gender' => 'Female',
            'date_of_birth' => '1995-01-01', 'legal_acceptance' => true, 'terms_version' => $legal['terms'], 'privacy_version' => $legal['privacy']])
            ->assertRedirect(route('join.plan'))->assertSessionMissing(Google::SIGNUP);
        $member = User::whereEmail('test-google@gmail.com')->sole();
        $this->assertAuthenticatedAs($member);
        $this->assertNotNull($member->email_verified_at);
        $this->assertSame('google-test-id', $member->google_subject);
        $this->assertFalse($member->is_admin);
        $this->assertNull($member->admin_role_id);
        $this->assertSame(2, $member->onboarding_step);
        $this->assertSame(1, $member->profile()->count());
        $this->assertArrayNotHasKey('google_subject', $member->toArray());
        $this->assertSame('active', $member->status);
        // Laravel's test application reuses its guard object between requests.
        // Reload it from the genuine authenticated session, just as a new
        // browser request loads the committed database defaults.
        $this->app['auth']->forgetGuards();
        $this->post(route('join.plan.save'), ['plan' => 'free', 'months' => 1])->assertRedirect(route('join.complete'));
        $this->assertSame('free', app(CurrentMemberPlan::class)->code($member->refresh()));
        $this->assertSame(3, $member->onboarding_step);
        Http::assertSentCount(2);
        Mail::assertNothingSent();
    }

    public function test_workspace_signup_preserves_required_mobile_verification(): void
    {
        config(['pmwaypoint.signup_mobile_verification' => true]);
        $this->fakeProvider('test@company.example', domain: 'company.example');
        $this->googleCallback($this->authorization('register'))->assertRedirect(route('join.mobile'));
        $this->get(route('join.profile'))->assertRedirect(route('join.mobile'));
        $this->postJson(route('join.profile.save'), [])->assertForbidden();
        $this->assertGuest();
        $this->assertDatabaseMissing('users', ['email' => 'test@company.example']);
    }

    public function test_google_never_auto_links_existing_email_even_gmail(): void
    {
        $member = $this->eligibleUser();
        $this->fakeProvider();
        $this->googleCallback($this->authorization())->assertRedirect(route('login'))->assertSessionHas('google_auth_error');
        $this->assertGuest();
        $this->assertNull($member->refresh()->google_subject);
        $this->assertDatabaseCount('users', 1);
    }

    public function test_unverified_or_non_authoritative_email_cannot_start_registration(): void
    {
        $this->fakeProvider(verified: false);
        $this->googleCallback($this->authorization('register'))->assertRedirect(route('register'))->assertSessionMissing(Google::SIGNUP);
        $this->fakeProvider('thirdparty@example.com');
        $this->googleCallback($this->authorization('register'))->assertRedirect(route('register'))->assertSessionMissing(Google::SIGNUP);
        $this->assertGuest();
        $this->assertDatabaseCount('users', 0);
    }

    public function test_linked_member_signs_in_by_subject_and_replay_is_rejected(): void
    {
        $member = $this->eligibleUser(['google_subject' => 'google-test-id']);
        $this->fakeProvider();
        $flow = $this->authorization();
        $this->googleCallback($flow)->assertRedirect(route('dashboard'))->assertSessionMissing(Google::FLOW);
        $this->assertAuthenticatedAs($member);
        $this->assertSame(1, User::count());
        Http::assertSentCount(2);
        $this->googleCallback($flow)->assertRedirect(route('login'));
        Http::assertSentCount(2);
    }

    public function test_linked_member_two_factor_is_not_bypassed(): void
    {
        $member = User::factory()->withTwoFactor()->create(['email' => 'test-google@gmail.com', 'is_admin' => false, 'onboarding_step' => 3, 'google_subject' => 'google-test-id']);
        $this->fakeProvider();
        $this->googleCallback($this->authorization())->assertRedirect(route('two-factor.login'))->assertSessionHas('login.id', $member->id);
        $this->assertGuest();
    }

    public function test_google_does_not_authenticate_admin_inactive_or_changed_email(): void
    {
        $member = $this->eligibleUser(['google_subject' => 'google-test-id', 'is_admin' => true]);
        $this->fakeProvider();
        $this->googleCallback($this->authorization())->assertRedirect(route('login'));
        $this->assertGuest();
        $member->forceFill(['is_admin' => false, 'status' => 'suspended'])->save();
        $this->googleCallback($this->authorization())->assertRedirect(route('login'));
        $this->assertGuest();
        $member->forceFill(['status' => 'active', 'email' => 'different@gmail.com'])->save();
        $this->googleCallback($this->authorization())->assertRedirect(route('login'));
        $this->assertGuest();
    }

    public function test_explicit_connection_requires_recent_password_and_same_local_email(): void
    {
        $member = $this->eligibleUser();
        $this->actingAs($member)->post(route('google.link'))->assertRedirect(route('password.confirm'));
        $this->assertNull($member->refresh()->google_subject);
        $this->withSession(['auth.password_confirmed_at' => time()]);
        $this->fakeProvider('different@gmail.com');
        $this->googleCallback($this->authorization(link: true))->assertRedirect(route('security.edit'))->assertSessionHas('google_auth_error');
        $this->assertNull($member->refresh()->google_subject);
        $this->fakeProvider();
        $this->googleCallback($this->authorization(link: true))->assertRedirect(route('security.edit'))->assertSessionHas('google_auth_status');
        $this->assertSame('google-test-id', $member->refresh()->google_subject);
        $this->assertAuthenticatedAs($member);
    }
}
