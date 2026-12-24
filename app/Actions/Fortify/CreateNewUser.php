<?php

namespace App\Actions\Fortify;

use App\Support\SignupPasswordRules;
use App\Support\Legal\LegalPages;
use App\Models\User;
use App\Support\GoogleMemberAuth;
use App\Support\SignupVerificationMode;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Validator;
use Illuminate\Validation\ValidationException;
use Laravel\Fortify\Contracts\CreatesNewUsers;

class CreateNewUser implements CreatesNewUsers
{
    /** @param array<string, mixed> $input */
    public function create(array $input): User
    {
        $input['email'] = mb_strtolower(trim((string) ($input['email'] ?? '')));

        Validator::make($input, [
            'name' => ['nullable', 'string', 'max:255'],
            'email' => ['required', 'string', 'email', 'max:255'],
            'password' => ['required', 'string', SignupPasswordRules::rule(), 'confirmed'],
            'legal_acceptance' => ['accepted'],
            'gender' => ['required', 'in:Male,Female'],
            'date_of_birth' => ['required', 'date_format:Y-m-d', 'before_or_equal:today'],
        ])->validate();

        // Registration must be bound to the exact address verified in this browser session.
        $requiresCode = SignupVerificationMode::current() !== 'off';
        $google = GoogleMemberAuth::pendingSignup(request(), $input['email']);
        if ($google && \App\Support\ApplicationPath::matches(request(), 'register')) {
            throw ValidationException::withMessages(['email' => 'Continue your Google registration on the profile setup page.']);
        }
        $verified = request()->session()->get('signup_verified_email');
        if (is_array($verified) && ($verified['source'] ?? null) === 'google' && ! $google) {
            throw ValidationException::withMessages(['email' => 'Start your Google registration again or verify your email.']);
        }

        if ($requiresCode) {
            $verified = request()->session()->get('signup_verified_email');
            if (! is_array($verified) || ($verified['email'] ?? null) !== $input['email']
                || ($verified['expires_at'] ?? 0) < time()) {
                throw ValidationException::withMessages(['email' => 'Verify your email before creating an account.']);
            }
        }

        // Match the staged flow: never expose uniqueness before email ownership.
        // The database unique index remains the final concurrent-write guard.
        Validator::make($input, ['email' => ['unique:users,email']])->validate();

        $mobile = \App\Support\Onboarding\MobileVerification::verifiedPhone(request(), $input['email']);
        if (\App\Support\Onboarding\MobileVerification::required() && ! $mobile) {
            throw ValidationException::withMessages(['email' => 'Verify your mobile number before creating an account.']);
        }

        $name = ! empty($input['name']) ? trim((string) $input['name']) : explode('@', $input['email'])[0];

        try {
        $user = DB::transaction(function () use ($input, $name, $requiresCode, $mobile, $google): User {
            $legal = LegalPages::verifyAcceptance($input);
            $user = new User([
                'name' => $name,
                'email' => $input['email'],
                'password' => Hash::driver('bcrypt')->make($input['password']),
                'onboarding_step' => 1,
                'accepted_terms_version' => $legal['terms'],
                'accepted_privacy_version' => $legal['privacy'],
                'legal_accepted_at' => now(),
            ]);
            // The verification timestamp is guarded against mass assignment.
            // Assign it explicitly before the first insert (no extra query).
            if ($requiresCode || $google) {
                $user->email_verified_at = now();
            }
            if ($google) $user->google_subject = $google['subject'];
            $user->account_preferences = [
                'signup_personal' => ['gender' => $input['gender'], 'date_of_birth' => $input['date_of_birth']],
                ...($mobile ? ['signup_mobile_verified_at' => now()->toIso8601String(), 'signup_verified_mobile' => $mobile] : []),
            ];
            $user->save();
            $user->profile()->create(['visibility' => 'public', ...($mobile ? ['phone' => $mobile, 'contact_visibility' => 'private'] : [])]);

            return $user;
        });
        } catch (\Illuminate\Database\UniqueConstraintViolationException $exception) {
            if (! $google) throw $exception;
            throw ValidationException::withMessages(['email' => 'This registration could not be completed. Please sign in or start again.']);
        }

        // Staged registration clears verification only after the professional profile commits.
        if (! request()->session()->has('signup_pending_email')) {
            request()->session()->forget(['signup_verified_email', 'signup_email_challenge', 'signup_verified_mobile', 'signup_mobile_challenge', GoogleMemberAuth::SIGNUP]);
        }

        return $user;
    }
}
