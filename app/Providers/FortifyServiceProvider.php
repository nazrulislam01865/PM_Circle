<?php

namespace App\Providers;

use App\Actions\Fortify\CreateNewUser;
use App\Actions\Fortify\ResetUserPassword;
use App\Http\Responses\InvalidRecoveryLinkResponse;
use App\Http\Responses\PrivateResetLinkResponse;
use App\Http\Responses\RoleAwareLoginResponse;
use App\Http\Responses\RoleAwareLogoutResponse;
use App\Models\User;
use Illuminate\Support\Facades\Hash;
use Laravel\Fortify\Contracts\FailedPasswordResetLinkRequestResponse;
use Laravel\Fortify\Contracts\FailedPasswordResetResponse;
use Laravel\Fortify\Contracts\SuccessfulPasswordResetLinkRequestResponse;
use Laravel\Fortify\Contracts\LoginResponse;
use Laravel\Fortify\Contracts\LogoutResponse;
use Laravel\Fortify\Contracts\TwoFactorLoginResponse;
use App\Support\SignupVerificationMode;
use Illuminate\Cache\RateLimiting\Limit;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Support\ServiceProvider;
use Illuminate\Support\Str;
use Illuminate\Validation\Rules\Password;
use Inertia\Inertia;
use Laravel\Fortify\Features;
use Laravel\Fortify\Fortify;

class FortifyServiceProvider extends ServiceProvider
{
    /**
     * Register any application services.
     */
    public function register(): void
    {
        $this->app->bind(FailedPasswordResetResponse::class, InvalidRecoveryLinkResponse::class);
        $this->app->bind(SuccessfulPasswordResetLinkRequestResponse::class, PrivateResetLinkResponse::class);
        $this->app->bind(FailedPasswordResetLinkRequestResponse::class, PrivateResetLinkResponse::class);
        $this->app->singleton(LoginResponse::class, RoleAwareLoginResponse::class);
        $this->app->singleton(TwoFactorLoginResponse::class, RoleAwareLoginResponse::class);
        $this->app->singleton(LogoutResponse::class, RoleAwareLogoutResponse::class);
    }

    /**
     * Bootstrap any application services.
     */
    public function boot(): void
    {
        $this->configureActions();
        $this->configureViews();
        $this->configureRateLimiting();
    }

    /**
     * Configure Fortify actions.
     */
    private function configureActions(): void
    {
        Fortify::resetUserPasswordsUsing(ResetUserPassword::class);
        Fortify::createUsersUsing(CreateNewUser::class);

        // Password login uses Fortify for both entry points; email OTP is a separate member flow.
        Fortify::authenticateUsing(function (Request $request): ?User {
            $email = Str::lower(trim((string) $request->input('email', '')));
            $isAdminEntry = $request->routeIs('admin.login.store');
            if (! $isAdminEntry && ! \App\Support\ApplicationPath::matches($request, 'login')) {
                return null;
            }
            if (! $isAdminEntry) {
                $request->session()->forget(['member_login_challenge', 'login.id', 'login.remember']);
            }
            $user = User::query()->where('email', $email)->first();
            if ($isAdminEntry) {
                // Administrator sessions must not persist through remember-me cookies.
                $request->merge(['remember' => false]);
            }

            if (! $user || ! Hash::check((string) $request->input('password', ''), $user->password)
                || $user->is_admin !== $isAdminEntry || $user->status !== 'active'
                || $user->email_verified_at === null) {
                return null;
            }

            return $user;
        });
    }

    /**
     * Configure Fortify views.
     */
    private function configureViews(): void
    {
        Fortify::loginView(function (Request $request) {
            // A fresh sign-in should open Home, not a My Growth visit abandoned
            // earlier in this browser. A current protected Growth link is marked
            // by our auth middleware; the marker is never a destination URL.
            $intended = $request->session()->get('url.intended');
            if ($request->query('continue') !== 'growth' && is_string($intended)
                && parse_url($intended, PHP_URL_PATH) === route('dashboard', [], false)) {
                parse_str((string) parse_url($intended, PHP_URL_QUERY), $query);
                if (isset($query['growth'])) {
                    $request->session()->forget('url.intended');
                }
            }

            return Inertia::render('auth/login', [
                'canResetPassword' => Features::enabled(Features::resetPasswords()),
                'status' => $request->session()->get('status'),
                'googleAuthEnabled' => \App\Support\GoogleMemberAuth::enabled(),
                'googleAuthError' => $request->session()->get('google_auth_error'),
            ]);
        });

        Fortify::resetPasswordView(fn (Request $request) => Inertia::render('auth/reset-password', [
            'email' => $request->email,
            'token' => $request->route('token'),
            'passwordRules' => Password::defaults()->toPasswordRulesString(),
        ]));

        Fortify::requestPasswordResetLinkView(fn (Request $request) => Inertia::render('auth/forgot-password', [
            'status' => $request->session()->get('status'),
            'resetLinkMinutes' => (int) config('auth.passwords.'.config('auth.defaults.passwords', 'users').'.expire', 10),
        ]));

        Fortify::verifyEmailView(fn (Request $request) => Inertia::render('auth/verify-email', [
            'status' => $request->session()->get('status'),
        ]));

        Fortify::registerView(fn (Request $request) => Inertia::render('auth/RegisterStep1', [
            'passwordRules' => Password::defaults()->toPasswordRulesString(),
            'signupVerificationMode' => SignupVerificationMode::current(),
            'mobileRequired' => \App\Support\Onboarding\MobileVerification::required(),
            'googleAuthEnabled' => \App\Support\GoogleMemberAuth::enabled(),
            'googleAuthError' => $request->session()->get('google_auth_error'),
        ]));

        Fortify::twoFactorChallengeView(fn () => Inertia::render('auth/two-factor-challenge'));

        Fortify::confirmPasswordView(fn () => Inertia::render('auth/confirm-password'));
    }

    /**
     * Configure rate limiting.
     */
    private function configureRateLimiting(): void
    {
        RateLimiter::for('two-factor', function (Request $request) {
            return Limit::perMinute(5)->by($request->session()->get('login.id'));
        });

        RateLimiter::for('login', function (Request $request) {
            $email = Str::lower(trim((string) $request->input(Fortify::username(), '')));
            $throttleKey = Str::transliterate($email.'|'.$request->ip());

            if (\App\Support\ApplicationPath::matches($request, 'login')) {
                return [
                    Limit::perMinute(5)->by($throttleKey),
                    Limit::perMinutes(10, 10)->by('member-password-account:'.hash('sha256', $email)),
                ];
            }

            return Limit::perMinute(5)->by($throttleKey);
        });

        RateLimiter::for('passkeys', function (Request $request) {
            return Limit::perMinute(10)->by(
                ($request->input('credential.id') ?: $request->session()->getId()).'|'.$request->ip(),
            );
        });
    }
}
