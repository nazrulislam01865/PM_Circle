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
            'google-auth.signup_personal_import' => false, 'google-auth.client_id' => 'qa-client.example', 'google-auth.client_secret' => 'qa-only-fake', 'google-auth.redirect_uri' => null,
            'pmwaypoint.signup_verification_mode' => 'email', 'pmwaypoint.signup_mobile_verification' => false,
            'pmwaypoint.release_stage' => 'free',
        ]);
    }

    private function fakeProvider(string $email = 'test-google@gmail.com', string $subject = 'google-test-id', mixed $verified = true, ?string $domain = null, array $profile = [], ?string $scopes = null, mixed $people = null): void
    {
        Http::swap(new \Illuminate\Http\Client\Factory);
        Http::preventStrayRequests();
        Http::fake([
            Google::TOKEN_URL => Http::response(['access_token' => 'fake-ephemeral-token', 'token_type' => 'Bearer', 'refresh_token' => 'not-stored', ...($scopes === null ? [] : ['scope' => $scopes])]),
            Google::USERINFO_URL => Http::response([...$profile, 'sub' => $subject, 'email' => $email, 'email_verified' => $verified, ...($domain ? ['hd' => $domain] : [])]),
            ...(is_null($people) ? [] : [Google::PEOPLE_URL.'*' => $people]),
        ]);
    }

    private function authorization(string $intent = 'login', bool $link = false, ?string $expectedRedirect = null, ?bool $expectPersonal = null): array
    {
        $response = $link ? $this->post(route('google.link')) : $this->get(route('google.start', ['intent' => $intent]));
        $response->assertRedirect()->assertHeader('Referrer-Policy', 'no-referrer');
        $location = $response->headers->get('Location');
        $this->assertStringStartsWith(Google::AUTHORIZATION_URL.'?', $location);
        parse_str(parse_url($location, PHP_URL_QUERY), $query);
        $this->assertSame('S256', $query['code_challenge_method']);
        $this->assertSame('openid email profile'.(($expectPersonal ?? (!$link && $intent === 'register' && Google::personalImportEnabled())) ? ' '.Google::BIRTHDAY_SCOPE.' '.Google::GENDER_SCOPE : ''), $query['scope']);
        $this->assertSame('code', $query['response_type']);
        $this->assertSame($expectedRedirect ?? ('https://pmwaypoint.example'.route('google.callback', [], false)), $query['redirect_uri']);
        $this->assertArrayNotHasKey('client_secret', $query);
        $flow = session(Google::FLOW);
        $this->assertSame($query['state'], $flow['state']);
        $this->assertSame($query['redirect_uri'], $flow['redirect_uri']);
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

    public function test_explicit_callback_with_trailing_slash_is_used_for_authorization_and_token_exchange(): void
    {
        $member = $this->eligibleUser(['google_subject' => 'google-test-id']);
        $this->fakeProvider();
        $callback = 'https://pmwaypoint.example'.route('google.callback', [], false).'/';
        config(['google-auth.redirect_uri' => $callback]);
        $this->get(route('login'))->assertInertia(fn (Assert $page) => $page->where('googleAuthEnabled', true));
        $flow = $this->authorization(expectedRedirect: $callback);
        // Send the request to the exact URI registered at Google, not Laravel's no-slash helper.
        $this->get($callback.'?'.http_build_query(['state' => $flow['state'], 'code' => 'fixture-authorization-code']))
            ->assertRedirect(route('dashboard'))->assertSessionMissing(Google::FLOW);
        $this->assertAuthenticatedAs($member);
        Http::assertSent(fn ($request) => $request->url() === Google::TOKEN_URL
            && $request['redirect_uri'] === $callback && $request['code_verifier'] === $flow['verifier']);
        Http::assertSentCount(2);
    }

    public function test_explicit_callback_without_trailing_slash_remains_compatible(): void
    {
        $this->fakeProvider();
        $callback = 'https://pmwaypoint.example'.route('google.callback', [], false);
        config(['google-auth.redirect_uri' => $callback]);
        $flow = $this->authorization('register', expectedRedirect: $callback);
        $this->googleCallback($flow)->assertRedirect(route('join.profile'));
        Http::assertSent(fn ($request) => $request->url() === Google::TOKEN_URL && $request['redirect_uri'] === $callback);
    }

    public function test_callback_override_rejects_other_origins_paths_and_url_components(): void
    {
        $callback = 'https://pmwaypoint.example'.route('google.callback', [], false);
        $otherMount = config('launch.enabled') ? '/auth/google/callback' : '/home/auth/google/callback';
        foreach (['https://other.example'.route('google.callback', [], false), 'https://pmwaypoint.example'.$otherMount,
            $callback.'?next=https://other.example', $callback.'#fragment', $callback.'//', $callback.'/extra',
            str_replace('https://', 'http://', $callback), str_replace('https://', 'https://user@', $callback),
            str_replace('pmwaypoint.example', 'pmwaypoint.example:444', $callback), '/auth/google/callback'] as $invalid) {
            config(['google-auth.redirect_uri' => $invalid]);
            $this->assertFalse(Google::enabled(), $invalid);
        }
        $this->get(route('login'))->assertInertia(fn (Assert $page) => $page->where('googleAuthEnabled', false));
        $this->get(route('google.start'))->assertRedirect(route('login'))->assertSessionHas('google_auth_error');
        Http::assertNothingSent();
    }

    public function test_callback_change_midflow_requires_a_fresh_sign_in(): void
    {
        $this->fakeProvider();
        $callback = 'https://pmwaypoint.example'.route('google.callback', [], false);
        $flow = $this->authorization();
        config(['google-auth.redirect_uri' => $callback.'/']);
        $this->googleCallback($flow)->assertRedirect(route('login'))->assertSessionMissing(Google::FLOW);
        $this->assertGuest();
        Http::assertNothingSent();
    }

    public function test_google_signup_prefills_editable_names_only_and_keeps_required_profile_steps(): void
    {
        $this->fakeProvider(profile: ['given_name' => '  Aisha  Noor ', 'family_name' => 'Islam', 'name' => 'Different display',
            'gender' => 'female', 'birthdate' => '1990-01-01', 'picture' => 'https://example.test/private-picture', 'locale' => 'bn']);
        $this->googleCallback($this->authorization('register'))->assertRedirect(route('join.profile'))
            ->assertSessionHas(Google::SIGNUP.'.first_name', 'Aisha Noor')->assertSessionHas(Google::SIGNUP.'.last_name', 'Islam');
        $this->get(route('join.profile'))->assertInertia(fn (Assert $page) => $page
            ->component('auth/RegisterStep2')->where('googleSignup', true)->where('emailVerified', true)
            ->where('personal.first_name', 'Aisha Noor')->where('personal.last_name', 'Islam')
            ->missing('personal.gender')->missing('personal.date_of_birth')->missing('personal.picture'));
        $this->assertStringNotContainsString('private-picture', serialize(session()->all()));
        $this->assertGuest();
        $this->postJson(route('join.profile.save'), ['first_name' => 'Aisha Noor', 'last_name' => 'Islam'])
            ->assertUnprocessable()->assertJsonValidationErrors(['gender', 'date_of_birth', 'company', 'profession', 'legal_acceptance']);
        $legal = LegalPages::acceptance();
        $this->post(route('join.profile.save'), ['first_name' => 'Aisha', 'last_name' => 'Rahman', 'gender' => 'Female',
            'date_of_birth' => '1995-01-01', 'company' => 'Example Builders', 'profession' => 'Project Manager', 'legal_acceptance' => true, 'terms_version' => $legal['terms'], 'privacy_version' => $legal['privacy']])
            ->assertRedirect(route('join.plan'))->assertSessionMissing(Google::SIGNUP);
        $member = User::whereEmail('test-google@gmail.com')->sole();
        $this->assertSame('Aisha Rahman', $member->name);
        $this->assertSame('Aisha', $member->account_preferences['signup_personal']['first_name']);
        $this->assertSame('Rahman', $member->account_preferences['signup_personal']['last_name']);
    }

    public function test_google_optional_profile_names_handle_display_name_and_missing_or_invalid_claims(): void
    {
        foreach ([
            [['name' => 'নাজরুল ইসলাম'], 'নাজরুল', 'ইসলাম'],
            [['name' => 'Single'], 'Single', ''],
            [['given_name' => 'Mary Jane', 'name' => 'Mary Jane Watson'], 'Mary Jane', 'Watson'],
            [['family_name' => 'Watson', 'name' => 'Mary Jane Watson'], 'Mary Jane', 'Watson'],
            [['given_name' => ['invalid'], 'family_name' => str_repeat('x', 101), 'name' => '<b>Invalid</b>'], '', ''],
            [[], '', ''],
        ] as [$claims, $first, $last]) {
            $this->fakeProvider(profile: $claims);
            $identity = Google::identity('fixture-code', Google::random());
            $this->assertSame($first, $identity['first_name']);
            $this->assertSame($last, $identity['last_name']);
        }
    }

    public function test_existing_linked_member_google_login_does_not_overwrite_current_name(): void
    {
        $member = $this->eligibleUser(['google_subject' => 'google-test-id', 'name' => 'Local Member Name']);
        $this->fakeProvider(profile: ['given_name' => 'New', 'family_name' => 'Google Name']);
        $this->googleCallback($this->authorization())->assertRedirect(route('dashboard'));
        $this->assertAuthenticatedAs($member);
        $this->assertSame('Local Member Name', $member->refresh()->name);
    }

    public function test_google_signup_can_prefill_consent_based_gender_and_full_date_of_birth(): void
    {
        config(['google-auth.signup_personal_import' => true]);
        $this->fakeProvider(profile: ['given_name' => 'Aisha', 'family_name' => 'Islam'],
            scopes: 'openid email profile '.Google::GENDER_SCOPE.' '.Google::BIRTHDAY_SCOPE,
            people: Http::response(['genders' => [['value' => 'female']], 'birthdays' => [['date' => ['year' => 1994, 'month' => 2, 'day' => 25]]], 'other' => 'never-persist']));
        $flow = $this->authorization('register');
        $this->assertTrue($flow['import_personal']);
        $this->googleCallback($flow)->assertRedirect(route('join.profile'))
            ->assertSessionHas(Google::SIGNUP.'.gender', 'Female')->assertSessionHas(Google::SIGNUP.'.date_of_birth', '1994-02-25');
        Http::assertSentCount(3);
        Http::assertSent(function ($request) {
            if (! str_starts_with($request->url(), Google::PEOPLE_URL.'?')) return false;
            parse_str(parse_url($request->url(), PHP_URL_QUERY), $query);
            return $query === ['personFields' => 'genders,birthdays', 'sources' => 'READ_SOURCE_TYPE_PROFILE']
                && $request->hasHeader('Authorization', 'Bearer fake-ephemeral-token');
        });
        $this->get(route('join.profile'))->assertInertia(fn (Assert $page) => $page
            ->where('personal.first_name', 'Aisha')->where('personal.last_name', 'Islam')
            ->where('personal.gender', 'Female')->where('personal.date_of_birth', '1994-02-25')->missing('personal.other'));
        $this->assertStringNotContainsString('fake-ephemeral-token', serialize(session()->all()));
        $this->assertStringNotContainsString('never-persist', serialize(session()->all()));
        $this->assertGuest();
        $this->postJson(route('join.profile.save'), ['first_name' => 'Aisha', 'last_name' => 'Islam', 'gender' => 'Female', 'date_of_birth' => '1994-02-25'])
            ->assertUnprocessable()->assertJsonValidationErrors(['legal_acceptance']);
        $legal = LegalPages::acceptance();
        $this->post(route('join.profile.save'), ['first_name' => 'Aisha', 'last_name' => 'Islam', 'gender' => 'Male',
            'date_of_birth' => '1995-01-01', 'company' => 'Example Builders', 'profession' => 'Project Manager', 'legal_acceptance' => true, 'terms_version' => $legal['terms'], 'privacy_version' => $legal['privacy']])
            ->assertRedirect(route('join.plan'))->assertSessionMissing(Google::SIGNUP);
        $member = User::whereEmail('test-google@gmail.com')->sole();
        $this->assertSame('Male', $member->account_preferences['signup_personal']['gender']);
        $this->assertSame('1995-01-01', $member->account_preferences['signup_personal']['date_of_birth']);
    }

    public function test_google_signup_only_reads_fields_with_granted_scopes(): void
    {
        config(['google-auth.signup_personal_import' => true]);
        foreach ([Google::GENDER_SCOPE => ['genders', 'gender', 'date_of_birth'], Google::BIRTHDAY_SCOPE => ['birthdays', 'date_of_birth', 'gender']] as $scope => [$field, $present, $absent]) {
            $this->fakeProvider(scopes: 'openid email profile '.$scope,
                people: Http::response(['genders' => [['value' => 'male']], 'birthdays' => [['date' => ['year' => 1990, 'month' => 6, 'day' => 5]]]]));
            $identity = Google::identity('fixture-code', Google::random(), true);
            $this->assertArrayHasKey($present, $identity);
            $this->assertArrayNotHasKey($absent, $identity);
            Http::assertSentCount(3);
            Http::assertSent(function ($request) use ($field) {
                if (! str_starts_with($request->url(), Google::PEOPLE_URL.'?')) return false;
                parse_str(parse_url($request->url(), PHP_URL_QUERY), $query);
                return $query['personFields'] === $field;
            });
        }
    }

    public function test_missing_or_declined_optional_permissions_keep_registration_available(): void
    {
        config(['google-auth.signup_personal_import' => true]);
        $this->fakeProvider(scopes: 'openid email profile');
        $flow = $this->authorization('register');
        $this->googleCallback($flow)->assertRedirect(route('join.profile'))->assertSessionMissing(Google::SIGNUP.'.gender')
            ->assertSessionMissing(Google::SIGNUP.'.date_of_birth');
        Http::assertSentCount(2);
        $this->get(route('join.profile'))->assertInertia(fn (Assert $page) => $page->where('googleSignup', true)
            ->missing('personal.gender')->missing('personal.date_of_birth'));
    }

    public function test_cancelled_expanded_consent_allows_one_manual_signup_retry(): void
    {
        config(['google-auth.signup_personal_import' => true]);
        $this->fakeProvider();
        $flow = $this->authorization('register');
        $this->googleCallback($flow, ['error' => 'access_denied'])->assertRedirect(route('register'))
            ->assertSessionHas(Google::SKIP_PERSONAL_ONCE, true);
        Http::assertNothingSent();
        $this->assertGuest();
        $retry = $this->authorization('register', expectPersonal: false);
        $this->assertFalse($retry['import_personal']);
        $this->googleCallback($retry)->assertRedirect(route('join.profile'))->assertSessionMissing(Google::SKIP_PERSONAL_ONCE)
            ->assertSessionMissing(Google::SIGNUP.'.gender');
        Http::assertSentCount(2);
    }

    public function test_people_api_failure_and_malformed_or_partial_values_are_nonblocking(): void
    {
        config(['google-auth.signup_personal_import' => true]);
        $scope = Google::GENDER_SCOPE.' '.Google::BIRTHDAY_SCOPE;
        foreach ([
            Http::response([], 403),
            Http::response([], 429),
            Http::response('not json', 200),
            Http::response(['genders' => [['value' => 'unspecified']], 'birthdays' => [['date' => ['month' => 4, 'day' => 2]]]]),
            Http::response(['genders' => [['value' => 'custom']], 'birthdays' => [['date' => ['year' => 1991, 'month' => 2, 'day' => 29]]]]),
            Http::response(['genders' => [['value' => 'male'], ['value' => 'female']], 'birthdays' => [['date' => ['year' => 2100, 'month' => 1, 'day' => 1]]]]),
            Http::failedConnection('synthetic network outage'),
        ] as $people) {
            $this->fakeProvider(scopes: $scope, people: $people);
            $identity = Google::identity('fixture-code', Google::random(), true);
            $this->assertSame('test-google@gmail.com', $identity['email']);
            $this->assertArrayNotHasKey('gender', $identity);
            $this->assertArrayNotHasKey('date_of_birth', $identity);
            Http::assertSentCount(3);
        }
    }

    public function test_people_api_prefers_unambiguous_primary_profile_value(): void
    {
        config(['google-auth.signup_personal_import' => true]);
        $this->fakeProvider(scopes: Google::GENDER_SCOPE.' '.Google::BIRTHDAY_SCOPE,
            people: Http::response(['genders' => [['value' => 'male'], ['value' => 'female', 'metadata' => ['primary' => true]]],
                'birthdays' => [['date' => ['year' => 1988, 'month' => 10, 'day' => 10]], ['metadata' => ['primary' => true], 'date' => ['year' => 1992, 'month' => 2, 'day' => 29]]]]));
        $identity = Google::identity('fixture-code', Google::random(), true);
        $this->assertSame('Female', $identity['gender']);
        $this->assertSame('1992-02-29', $identity['date_of_birth']);
    }

    public function test_returning_member_and_login_or_link_never_request_or_import_personal_fields(): void
    {
        config(['google-auth.signup_personal_import' => true]);
        $member = $this->eligibleUser(['google_subject' => 'google-test-id', 'name' => 'Local Member']);
        $this->fakeProvider(scopes: Google::GENDER_SCOPE.' '.Google::BIRTHDAY_SCOPE);
        $flow = $this->authorization('login');
        $this->assertFalse($flow['import_personal']);
        $this->googleCallback($flow)->assertRedirect(route('dashboard'))->assertSessionMissing(Google::SIGNUP);
        Http::assertSentCount(2);
        $this->assertAuthenticatedAs($member);
        $this->assertSame('Local Member', $member->refresh()->name);
        // A returning member using the signup button must not make another People API call.
        $this->fakeProvider(scopes: Google::GENDER_SCOPE.' '.Google::BIRTHDAY_SCOPE);
        $identity = Google::identity('fixture-code', Google::random(), true);
        Http::assertSentCount(2);
        $this->assertArrayNotHasKey('gender', $identity);
        $this->assertArrayNotHasKey('date_of_birth', $identity);
    }

    public function test_disabled_import_or_configuration_disabled_midflow_never_calls_people_api(): void
    {
        $this->fakeProvider(scopes: Google::GENDER_SCOPE.' '.Google::BIRTHDAY_SCOPE);
        $identity = Google::identity('fixture-code', Google::random(), true);
        Http::assertSentCount(2);
        $this->assertArrayNotHasKey('gender', $identity);
        config(['google-auth.signup_personal_import' => true]);
        $flow = $this->authorization('register');
        config(['google-auth.signup_personal_import' => false]);
        $this->fakeProvider(scopes: Google::GENDER_SCOPE.' '.Google::BIRTHDAY_SCOPE);
        $this->googleCallback($flow)->assertRedirect(route('join.profile'))->assertSessionMissing(Google::SIGNUP.'.gender');
        Http::assertSentCount(2);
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
            'date_of_birth' => '1995-01-01', 'company' => 'Example Builders', 'profession' => 'Project Manager', 'legal_acceptance' => true, 'terms_version' => $legal['terms'], 'privacy_version' => $legal['privacy']])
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
