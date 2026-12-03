<?php

namespace App\Http\Controllers\Auth;

use App\Http\Controllers\Controller;
use App\Mail\SignupVerificationCode;
use App\Models\User;
use App\Services\Email\EmailService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;
use Laravel\Fortify\Contracts\LoginResponse;
use Laravel\Fortify\Features;
use Laravel\Fortify\Fortify;
use Throwable;

/** Guest-only email challenge. No password or plaintext code is retained in the session. */
final class MemberLoginCodeController extends Controller
{
    private const SESSION = 'member_login_challenge';
    private const LIFETIME = 900;

    public function start(Request $request, EmailService $mail): JsonResponse
    {
        $data = $request->validate([
            'email' => ['required', 'email', 'max:255'],
            'mode' => ['required', 'in:password,otp'],
            'password' => ['required_if:mode,password', 'nullable', 'string', 'max:1024'],
            'remember' => ['sometimes', 'boolean'],
        ]);
        $email = Str::lower(trim($data['email']));
        $this->limit('member-login-start:'.hash('sha256', $email.'|'.$request->ip()), 5, 60);
        $this->limit('member-login-account:'.hash('sha256', $email), 10, 600);
        $request->session()->forget(['login.id', 'login.remember', self::SESSION]);
        $user = $this->eligible($email);
        if ($data['mode'] === 'password' && (! $user || ! Hash::check($data['password'], $user->password))) {
            throw ValidationException::withMessages(['login' => 'Sign-in failed. Check your email and password, or use Forgot password.']);
        }
        return $this->issue($request, $mail, $email, $data['mode'], $user, (bool) ($data['remember'] ?? false));
    }

    public function resend(Request $request, EmailService $mail): JsonResponse
    {
        $challenge = $request->session()->get(self::SESSION);
        if (! is_array($challenge) || ($challenge['authorization_expires'] ?? 0) <= time()) {
            throw ValidationException::withMessages(['code' => 'Start your login again.']);
        }
        if ($challenge['sent_at'] > time() - 60) {
            return response()->json(['message' => 'Please wait before requesting another code.'], 429);
        }
        $user = $this->eligible($challenge['email']);
        if (! $this->matches($user, $challenge)) $user = null;
        if ($challenge['mode'] === 'password' && ! $user) {
            $request->session()->forget(self::SESSION);
            throw ValidationException::withMessages(['code' => 'Start your login again.']);
        }
        return $this->issue($request, $mail, $challenge['email'], $challenge['mode'], $user, $challenge['remember'], $challenge['authorization_expires']);
    }

    public function verify(Request $request): mixed
    {
        $data = $request->validate(['code' => ['required', 'string', 'regex:/^[0-9]{6}$/']]);
        $challenge = $request->session()->get(self::SESSION);
        if (! is_array($challenge) || $challenge['expires_at'] <= time() || $challenge['authorization_expires'] <= time()) {
            throw ValidationException::withMessages(['code' => 'Your code has expired. Start again or request a new code.']);
        }
        $key = 'member-login-verify:'.$challenge['id'];
        $this->limit($key, 5, self::LIFETIME);
        if (! hash_equals($challenge['hash'], $this->codeHash($challenge['id'], $data['code']))) {
            throw ValidationException::withMessages(['code' => 'Incorrect verification code.']);
        }
        $user = $this->eligible($challenge['email']);
        if (! ($challenge['delivered'] ?? false) || ! $this->matches($user, $challenge) || ! Cache::add('member-login-used:'.$challenge['id'], true, self::LIFETIME)) {
            throw ValidationException::withMessages(['code' => 'Unable to verify this login. Start again.']);
        }
        $request->session()->forget([self::SESSION, 'login.id', 'login.remember']);
        $request->session()->regenerate();
        // Preserve Fortify authenticator/recovery-code enforcement for both methods.
        if (Features::enabled(Features::twoFactorAuthentication()) && $user->two_factor_secret
            && (! Fortify::confirmsTwoFactorAuthentication() || $user->two_factor_confirmed_at !== null)) {
            $request->session()->put(['login.id' => $user->id, 'login.remember' => $challenge['remember']]);
            \Laravel\Fortify\Events\TwoFactorAuthenticationChallenged::dispatch($user);
            return redirect()->route('two-factor.login');
        }
        Auth::guard(config('fortify.guard', 'web'))->login($user, $challenge['remember']);
        $request->session()->regenerate();
        return app(LoginResponse::class)->toResponse($request);
    }

    public function cancel(Request $request): JsonResponse
    {
        $request->session()->forget(self::SESSION);
        return response()->json(['message' => 'Login cancelled.']);
    }

    private function eligible(string $email): ?User
    {
        return User::query()->where('email', $email)->where('is_admin', false)->where('status', 'active')->whereNotNull('email_verified_at')->first();
    }

    private function matches(?User $user, array $challenge): bool
    {
        return $user !== null && $challenge['user_id'] === $user->id
            && hash_equals($challenge['password_fingerprint'], $this->fingerprint($user));
    }

    private function fingerprint(User $user): string
    {
        return hash_hmac('sha256', $user->password, config('app.key'));
    }

    private function codeHash(string $id, string $code): string
    {
        return hash_hmac('sha256', 'member-login:'.$id.':'.$code, config('app.key'));
    }

    private function limit(string $key, int $max, int $seconds): void
    {
        if (RateLimiter::tooManyAttempts($key, $max)) {
            throw ValidationException::withMessages(['code' => 'Too many attempts. Please try again later.']);
        }
        RateLimiter::hit($key, $seconds);
    }

    private function issue(Request $request, EmailService $mail, string $email, string $mode, ?User $user, bool $remember, ?int $authorizationExpires = null): JsonResponse
    {
        $this->limit('member-login-email:'.hash('sha256', $email), 3, 600);
        $id = (string) Str::uuid();
        $code = (string) random_int(100000, 999999);
        $now = time();
        $authorizationExpires ??= $now + 1800;
        $expires = min($now + self::LIFETIME, $authorizationExpires);
        $delivered = false;
        if ($user) {
            try {
                // The configured failover mailer includes a log fallback; it cannot
                // guarantee real delivery and must not receive authentication codes.
                if (! app()->environment('testing') && config('transactional-mail.provider') === 'laravel'
                    && in_array(config('mail.default'), ['log', 'array', 'failover'], true)) {
                    throw new \RuntimeException('Email delivery unavailable.');
                }
                $mail->send($email, new SignupVerificationCode($code, login: true), view('mail.signup-verification-code-text', ['code' => $code, 'login' => true])->render());
                $delivered = true;
            } catch (Throwable $exception) {
                Log::warning('Member login code delivery failed.', ['exception_type' => $exception::class]);
                if ($mode === 'password') return response()->json(['message' => 'Unable to send your login code. Please try again.'], 503);
                // Keep the account binding so a later resend can recover from a
                // transport failure. Never accept a code for an unsent challenge.
                // The response remains identical to an unknown-account response.
            }
        }
        $request->session()->put(self::SESSION, [
            'id' => $id, 'email' => $email, 'mode' => $mode, 'user_id' => $user?->id,
            'password_fingerprint' => $user ? $this->fingerprint($user) : '',
            'hash' => $this->codeHash($id, $code), 'remember' => $remember, 'delivered' => $delivered,
            'expires_at' => $expires, 'authorization_expires' => $authorizationExpires, 'sent_at' => $now,
        ]);
        return response()->json(['message' => $mode === 'password' ? 'Verification code sent.' : 'If this email is eligible, a login code will be sent. If it does not arrive, use Resend code.', 'expires_in' => $expires - $now, 'resend_in' => 60]);
    }
}
