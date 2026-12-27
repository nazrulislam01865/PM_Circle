<?php

namespace App\Http\Controllers\Auth;

use App\Http\Controllers\Controller;
use App\Models\User;
use App\Support\GoogleMemberAuth as Google;
use App\Support\Onboarding\MobileVerification;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Laravel\Fortify\Features;
use Laravel\Fortify\Fortify;
use RuntimeException;
use Throwable;

final class GoogleMemberAuthController extends Controller
{
    private const FAILURE = 'Google sign-in could not be completed. Please try again or use email sign-in.';
    private const EXISTING = 'If you already have an account, sign in using your existing method, then connect Google in Security settings.';

    public function start(Request $request): RedirectResponse
    {
        $intent = $request->query('intent') === 'register' ? 'register' : 'login';
        if (! Google::enabled()) return $this->failure($intent, 'Google sign-in is not configured. Please use email.');
        return $this->begin($request, $intent);
    }

    public function link(Request $request): RedirectResponse
    {
        if (! Google::enabled() || ! Google::eligible($request->user()) || $request->user()->onboarding_step < 3) {
            return $this->failure('link', 'Google connection is unavailable for this account.');
        }
        if (! Google::recentlyConfirmedPassword($request)) {
            // Fortify must return to a GET screen, not to this POST-only route.
            $request->session()->put('url.intended', route('security.edit'));
            return $this->private(redirect()->route('password.confirm'));
        }
        if ($request->user()->google_subject !== null) return $this->failure('link', 'This account already has a Google connection.');
        return $this->begin($request, 'link');
    }

    private function begin(Request $request, string $intent): RedirectResponse
    {
        $state = Google::random();
        $verifier = Google::random();
        $importPersonal = $intent === 'register' && Google::personalImportEnabled()
            && ! $request->session()->pull(Google::SKIP_PERSONAL_ONCE, false);
        $request->session()->regenerate();
        $request->session()->put(Google::FLOW, [
            'state' => $state, 'verifier' => $verifier, 'intent' => $intent,
            'redirect_uri' => Google::callbackUrl(),
            'import_personal' => $importPersonal,
            'expires_at' => time() + Google::FLOW_TTL,
            'member_id' => $intent === 'link' ? $request->user()->id : null,
            'password_fingerprint' => $intent === 'link' ? Google::passwordFingerprint($request->user()) : null,
        ]);
        return $this->private(redirect()->away(Google::authorizationUrl($state, $verifier, $importPersonal)));
    }

    public function callback(Request $request): RedirectResponse
    {
        // Consume even on denial, malformed response or provider failure. Session
        // route locks and the atomic cross-request used marker also stop replay.
        $flow = $request->session()->pull(Google::FLOW);
        $intent = is_array($flow) && in_array($flow['intent'] ?? null, ['login', 'register', 'link'], true) ? $flow['intent'] : 'login';
        $state = $request->query('state');
        $code = $request->query('code');
        if (! Google::enabled() || ! is_array($flow) || ($flow['expires_at'] ?? 0) <= time()
            || ! is_string($state) || ! preg_match('/^[A-Za-z0-9_-]{43}$/D', $state)
            || ! is_string($flow['state'] ?? null) || ! hash_equals($flow['state'], $state)
            || ! is_string($flow['verifier'] ?? null) || ! preg_match('/^[A-Za-z0-9_-]{43}$/D', $flow['verifier'])
            // If configuration changes mid-flow, restart instead of exchanging a code
            // with a redirect URI different from the one used for authorization.
            || ! is_string($flow['redirect_uri'] ?? null) || $flow['redirect_uri'] !== Google::callbackUrl()
            || ($intent === 'link' ? ! $this->linkOwner($request, $flow, $request->user()) : $request->user() !== null)) {
            return $this->failure($intent, self::FAILURE);
        }

        try {
            if (! Cache::add('google-auth-used:'.hash('sha256', $state), true, Google::FLOW_TTL + 60)
                || $request->query('error') !== null || ! is_string($code) || $code === '' || strlen($code) > 4096) {
                if ($intent === 'register' && ($flow['import_personal'] ?? false) === true
                    && $request->query('error') === 'access_denied') {
                    // If the entire consent request was cancelled, a deliberate
                    // retry can use the normal login-only scopes and manual form.
                    $request->session()->put(Google::SKIP_PERSONAL_ONCE, true);
                    return $this->failure($intent, 'Google signup was cancelled. Try again without optional profile permissions, or use email.');
                }
                return $this->failure($intent, self::FAILURE);
            }
            $identity = Google::identity($code, $flow['verifier'], $intent === 'register' && ($flow['import_personal'] ?? false) === true);
            if ($intent === 'link') return $this->connect($request, $flow, $identity);

            $member = User::query()->where('google_subject', $identity['subject'])->first();
            if ($member !== null) {
                // A provider email change does not silently update or verify the local account.
                if (! Google::eligible($member) || strtolower($member->email) !== $identity['email']) {
                    return $this->failure($intent, self::FAILURE);
                }
                return $this->signIn($request, $member);
            }

            // Never match an existing account by email alone, even Gmail or Workspace.
            if (! $identity['authoritative'] || User::query()->whereRaw('lower(email) = ?', [$identity['email']])->exists()) {
                return $this->failure($intent, self::EXISTING.' For a new account, use email registration if Google cannot verify your mailbox.');
            }

            // Keep the existing legal acceptance, required personal details,
            // optional mandatory mobile verification, and plan-selection flow.
            $expires = time() + Google::SIGNUP_TTL;
            $request->session()->forget(['member_login_challenge', 'login.id', 'login.remember', 'signup_pending_email',
                'signup_verified_email', 'signup_email_challenge', 'signup_mobile_challenge', 'signup_verified_mobile', 'signup_completed_plan', 'url.intended']);
            $request->session()->regenerate();
            $request->session()->put([
                Google::SIGNUP => ['subject' => $identity['subject'], 'email' => $identity['email'], 'expires_at' => $expires,
                    'first_name' => $identity['first_name'], 'last_name' => $identity['last_name'],
                    ...array_intersect_key($identity, array_flip(['gender', 'date_of_birth']))],
                'signup_pending_email' => ['email' => $identity['email'], 'expires_at' => $expires],
                'signup_verified_email' => ['email' => $identity['email'], 'expires_at' => $expires, 'source' => 'google'],
            ]);
            return $this->private(redirect()->route(MobileVerification::required() ? 'join.mobile' : 'join.profile'));
        } catch (Throwable $exception) {
            // Never log URLs, authorization codes, provider bodies, tokens, emails or subjects.
            Log::warning('Google member authentication failed.', ['exception_type' => $exception::class]);
            return $this->failure($intent, self::FAILURE);
        }
    }

    private function linkOwner(Request $request, array $flow, ?User $owner): bool
    {
        return Google::eligible($owner) && $owner->onboarding_step >= 3
            && ($flow['member_id'] ?? null) === $owner->id && Google::recentlyConfirmedPassword($request)
            && is_string($flow['password_fingerprint'] ?? null)
            && hash_equals($flow['password_fingerprint'], Google::passwordFingerprint($owner));
    }

    private function connect(Request $request, array $flow, array $identity): RedirectResponse
    {
        DB::transaction(function () use ($request, $flow, $identity) {
            $owner = User::query()->lockForUpdate()->find($request->user()->id);
            if (! $this->linkOwner($request, $flow, $owner) || strtolower($owner->email) !== $identity['email']
                || ($owner->google_subject !== null && $owner->google_subject !== $identity['subject'])
                || User::query()->where('google_subject', $identity['subject'])->whereKeyNot($owner->id)->exists()) {
                throw new RuntimeException('Google connection refused.');
            }
            $owner->google_subject = $identity['subject'];
            $owner->save(); // Database uniqueness is the concurrent-link guard.
        });
        return $this->private(redirect()->route('security.edit')->with('google_auth_status', 'Your Google account is connected.'));
    }

    private function signIn(Request $request, User $member): RedirectResponse
    {
        $request->session()->forget([Google::SIGNUP, 'member_login_challenge', 'login.id', 'login.remember',
            'signup_pending_email', 'signup_verified_email', 'signup_email_challenge', 'signup_mobile_challenge',
            'signup_verified_mobile', 'signup_completed_plan', 'url.intended', 'auth.password_confirmed_at']);
        $request->session()->regenerate();
        // Same Fortify authenticator/recovery-code gate as member email OTP.
        if (Features::enabled(Features::twoFactorAuthentication()) && $member->two_factor_secret
            && (! Fortify::confirmsTwoFactorAuthentication() || $member->two_factor_confirmed_at !== null)) {
            $request->session()->put(['login.id' => $member->id, 'login.remember' => false]);
            \Laravel\Fortify\Events\TwoFactorAuthenticationChallenged::dispatch($member);
            return $this->private(redirect()->route('two-factor.login'));
        }
        Auth::guard(config('fortify.guard', 'web'))->login($member, false);
        $request->session()->regenerate();
        return $this->private(redirect()->route($member->onboarding_step < 2 ? 'join.profile' : ($member->onboarding_step < 3 ? 'join.plan' : 'dashboard')));
    }

    private function failure(string $intent, string $message): RedirectResponse
    {
        $destination = $intent === 'link' ? 'security.edit' : ($intent === 'register' ? 'register' : 'login');
        return $this->private(redirect()->route($destination)->with('google_auth_error', $message));
    }

    private function private(RedirectResponse $response): RedirectResponse
    {
        return $response->header('Cache-Control', 'no-store, private')->header('Referrer-Policy', 'no-referrer');
    }
}
