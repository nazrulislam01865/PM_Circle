<?php

namespace App\Http\Controllers\Onboarding;

use App\Http\Controllers\Controller;
use App\Actions\Fortify\CreateNewUser;
use App\Models\User;
use App\Support\GoogleMemberAuth;
use App\Support\SignupVerificationMode;
use App\Support\Legal\LegalPages;
use App\Support\Onboarding\MobileVerification;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\DB;
use App\Domain\Billing\Actions\SetTemporaryMembership;
use App\Domain\Identity\Actions\CompleteProfessionalProfile;
use App\Http\Requests\Onboarding\SaveProfileRequest;
use App\Models\Plan;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;
use Inertia\Inertia;
use Inertia\Response;

class OnboardingController extends Controller
{
    public function beginRegistration(Request $request): RedirectResponse
    {
        abort_if($request->user(), 403);
        $request->merge(['email' => mb_strtolower(trim((string) $request->input('email')))]);
        $data = $request->validate(['email' => ['required', 'email', 'max:255']]);
        $email = mb_strtolower(trim($data['email']));
        $verified = $request->session()->get('signup_verified_email');
        if (is_array($verified) && ($verified['source'] ?? null) === 'google'
            && ! GoogleMemberAuth::pendingSignup($request, $email)) {
            throw ValidationException::withMessages(['email' => 'Start your Google registration again or verify your email.']);
        }
        if (SignupVerificationMode::current() !== 'off' && (! is_array($verified)
            || ($verified['email'] ?? null) !== $email || ($verified['expires_at'] ?? 0) < time())) {
            throw ValidationException::withMessages(['email' => 'Verify this email address to continue.']);
        }
        // Only the mailbox owner needs to be told to sign in instead.
        if (User::query()->where('email', $email)->exists()) {
            throw ValidationException::withMessages(['email' => 'This email is already registered. Please log in.']);
        }
        $request->session()->put('signup_pending_email', [
            'email' => $email,
            'expires_at' => SignupVerificationMode::current() === 'off' ? time() + 1800 : $verified['expires_at'],
        ]);

        return to_route(MobileVerification::required() && ! MobileVerification::verifiedPhone($request, $email) ? 'join.mobile' : 'join.profile');
    }

    private function pendingEmail(Request $request): ?string
    {
        $pending = $request->session()->get('signup_pending_email');
        $verified = $request->session()->get('signup_verified_email');
        if (! is_array($pending) || ($pending['expires_at'] ?? 0) < time()) return null;
        if (is_array($verified) && ($verified['source'] ?? null) === 'google'
            && ! GoogleMemberAuth::pendingSignup($request, $pending['email'] ?? null)) return null;
        if (SignupVerificationMode::current() !== 'off' && (! is_array($verified)
            || ($verified['expires_at'] ?? 0) < time()
            || ($verified['email'] ?? null) !== ($pending['email'] ?? null))) return null;
        return $pending['email'] ?? null;
    }

    public function mobile(Request $request): Response|RedirectResponse
    {
        $email = $this->pendingEmail($request);
        if (! $email) return to_route('join.account');
        if (! MobileVerification::required() || (MobileVerification::verifiedPhone($request, $email) && ! $request->boolean('change'))) return to_route('join.profile');
        return Inertia::render('auth/RegisterStepMobile');
    }

    public function profile(Request $request): Response|RedirectResponse
    {
        if (! $request->user()) {
            $email = $this->pendingEmail($request);
            if (! $email) return to_route('join.account');
            if (MobileVerification::required() && ! MobileVerification::verifiedPhone($request, $email)) return to_route('join.mobile');
            return Inertia::render('auth/RegisterStep2', [
                'isGuest' => true, 'email' => $email, 'emailVerified' => SignupVerificationMode::current() !== 'off' || GoogleMemberAuth::pendingSignup($request, $email) !== null, 'mobileRequired' => MobileVerification::required(), 'name' => '',
                'googleSignup' => GoogleMemberAuth::pendingSignup($request, $email) !== null,
                'legalVersions' => LegalPages::acceptance(),
            ]);
        }
        if (! $request->user()->hasVerifiedEmail()) return to_route('verification.notice');
        if ($request->user()->onboarding_step >= 3) return to_route('dashboard');

        return Inertia::render('auth/RegisterStep2', [
            'name' => $request->user()->name,
            'personal' => $request->user()->account_preferences['signup_personal'] ?? [],
            'emailVerified' => $request->user()->email_verified_at !== null,
            'mobileRequired' => ! empty($request->user()->account_preferences['signup_mobile_verified_at']),
        ]);
    }

    public function saveProfile(SaveProfileRequest $request, CompleteProfessionalProfile $action, CreateNewUser $register): RedirectResponse
    {
        abort_if($request->user() && $request->user()->onboarding_step >= 3, 403);
        $data = $request->validated();
        $pendingEmail = $request->user() ? null : $this->pendingEmail($request);
        if (! $request->user() && ! $pendingEmail) return to_route('join.account');
        $googleSignup = ! $request->user() && GoogleMemberAuth::pendingSignup($request, $pendingEmail) !== null;
        // Google members can later set a password via the ordinary verified
        // recovery flow. Until then this server-generated credential is never exposed.
        $password = $googleSignup ? \Illuminate\Support\Str::random(56).'aA0!' : ($data['password'] ?? null);
        $user = DB::transaction(function () use ($request, $action, $register, $data, $pendingEmail, $googleSignup, $password): User {
            $user = $request->user() ?? $register->create([
                'email' => $pendingEmail,
                'name' => $data['name'],
                'gender' => $data['gender'],
                'date_of_birth' => $data['date_of_birth'],
                'password' => $password,
                'password_confirmation' => $googleSignup ? $password : ($data['password_confirmation'] ?? null),
                'legal_acceptance' => $data['legal_acceptance'],
                'terms_version' => $data['terms_version'] ?? null,
                'privacy_version' => $data['privacy_version'] ?? null,
            ]);
            $action->execute($user, $data);

            return $user;
        });
        if (! $request->user()) {
            Auth::login($user);
            $request->session()->regenerate();
            $request->session()->forget(['signup_pending_email', 'signup_verified_email', 'signup_email_challenge', 'signup_mobile_challenge', 'signup_verified_mobile', GoogleMemberAuth::SIGNUP]);
        }

        return to_route('join.plan');
    }

    public function plan(Request $request): Response|RedirectResponse
    {
        if ($request->user()->onboarding_step >= 3) return to_route('dashboard');

        return Inertia::render('auth/RegisterStep3', [
            'plans' => $this->catalog(signup: true),
            'previewPlans' => $this->previewCatalog(),
            'temporaryAccessEnabled' => SetTemporaryMembership::enabled(),
            'mobileRequired' => ! empty($request->user()->account_preferences['signup_mobile_verified_at']),
        ]);
    }

    public function choosePlan(Request $request, SetTemporaryMembership $temporary): RedirectResponse
    {
        if ($request->user()->onboarding_step >= 3) return to_route('dashboard');
        $data = $request->validate([
            'plan' => ['required', Rule::in(['free', 'plus', 'pro'])],
            'months' => ['required', 'integer', 'min:1', 'max:60'],
        ]);
        if ($data['plan'] !== 'free' && ! SetTemporaryMembership::enabled()) {
            throw ValidationException::withMessages(['plan' => 'This plan is unavailable without checkout or complimentary access. You can start with Free.']);
        }

        $temporary->execute($request->user(), $data['plan'], (int) $data['months'], signup: true);

        $request->session()->put('signup_completed_plan', app(\App\Domain\Billing\Queries\CurrentMemberPlan::class)->code($request->user()));
        return to_route('join.complete');
    }

    public function complete(Request $request): Response|RedirectResponse
    {
        $plan = $request->session()->get('signup_completed_plan');
        if (! $plan || $request->user()->onboarding_step < 3) return to_route('dashboard');
        return Inertia::render('auth/RegisterStepComplete', [
            'name' => $request->user()->name, 'plan' => ucfirst(app(\App\Domain\Billing\Queries\CurrentMemberPlan::class)->code($request->user())),
            'emailVerified' => $request->user()->email_verified_at !== null,
            'mobileVerified' => ! empty($request->user()->account_preferences['signup_mobile_verified_at']),
        ]);
    }

    /** Display-only published tiers; never carry prices or signup authorization. */
    public function previewCatalog(): array
    {
        if (! \App\Domain\Billing\Policies\FreeRelease::active()) return [];

        return Plan::query()->where('active', true)->where('signup_visible', true)
            ->whereIn('code', ['plus', 'pro'])->orderBy('code')
            ->get(['code', 'name', 'benefits'])->map(fn (Plan $plan) => [
                'code' => $plan->code, 'name' => $plan->name, 'benefits' => $plan->benefits ?? [],
            ])->all();
    }

    /** @return array<int, array<string, mixed>> */
    public function catalog(bool $signup = false): array
    {
        return Plan::query()->where('active', true)
            ->whereIn('code', \App\Domain\Billing\Policies\FreeRelease::active() ? ['free'] : ['free', 'plus', 'pro'])
            ->when($signup, fn ($query) => $query->where('signup_visible', true))
            ->when($signup && ! SetTemporaryMembership::enabled(), fn ($query) => $query->where('code', 'free'))
            ->orderByRaw("CASE code WHEN 'free' THEN 0 WHEN 'plus' THEN 1 WHEN 'pro' THEN 2 ELSE 3 END")
            ->with(['prices' => fn ($query) => $query->latestVersion()->where('active', true)->orderBy('months')])
            ->get()->map(fn (Plan $plan) => [
                'code' => $plan->code, 'name' => $plan->name, 'benefits' => $plan->benefits ?? [],
                ...($signup ? ['signup_badge' => $plan->signup_badge] : []),
                'prices' => $plan->prices->unique('months')->values()->map(fn ($price) => [
                    'months' => $price->months, 'amount_minor' => $price->amount_minor, 'currency' => $price->currency,
                ])->all(),
            ])->all();
    }
}


