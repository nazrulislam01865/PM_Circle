<?php

namespace App\Http\Requests\Onboarding;

use Illuminate\Foundation\Http\FormRequest;
use App\Support\SignupPasswordRules;
use App\Support\SignupVerificationMode;
use App\Support\GoogleMemberAuth;
use Illuminate\Validation\Rule;

class SaveProfileRequest extends FormRequest
{
    public function authorize(): bool
    {
        if ($this->user()) {
            return $this->user()->hasVerifiedEmail();
        }

        $pending = $this->session()->get('signup_pending_email');
        $verified = $this->session()->get('signup_verified_email');
        if (is_array($verified) && ($verified['source'] ?? null) === 'google'
            && ! GoogleMemberAuth::pendingSignup($this)) return false;

        return is_array($pending) && ($pending['expires_at'] ?? 0) >= time()
            && (! \App\Support\Onboarding\MobileVerification::required() || \App\Support\Onboarding\MobileVerification::verifiedPhone($this, $pending['email']) !== null)
            && (SignupVerificationMode::current() === 'off'
                || (is_array($verified) && ($verified['expires_at'] ?? 0) >= time()
                    && ($verified['email'] ?? null) === ($pending['email'] ?? null)));
    }

    protected function prepareForValidation(): void
    {
        if ($this->hasAny(['first_name', 'last_name'])) {
            $first = $this->input('first_name');
            $last = $this->input('last_name');
            $this->merge(['name' => is_string($first) && is_string($last) ? trim($first).' '.trim($last) : '']);
        }
    }

    public function messages(): array
    {
        return [
            'first_name.required' => 'Enter your first name.',
            'last_name.required' => 'Enter your last name.',
            'gender.required' => 'Select your gender.',
            'gender.in' => 'Select Male or Female.',
            'company.required' => 'Enter your company name.',
            'profession.required' => 'Select or enter your profession.',
            'date_of_birth.required' => 'Enter your date of birth.',
            'date_of_birth.date_format' => 'Enter a valid date of birth.',
            'date_of_birth.before_or_equal' => 'Date of birth cannot be in the future.',
            'resume.prohibited' => 'Resume uploads are available after registration in your profile.',
            'legal_acceptance.accepted' => 'Accept the Terms and Privacy Policy to continue.',
        ];
    }

    public function rules(): array
    {
        return [
            'first_name' => ['required', 'string', 'max:100'],
            'last_name' => ['required', 'string', 'max:100'],
            'gender' => ['required', Rule::in(['Male', 'Female'])],
            'date_of_birth' => ['required', 'date_format:Y-m-d', 'before_or_equal:today'],
            'company' => ['required', 'string', 'max:160'],
            'profession' => ['required', 'string', 'max:80'],
            'name' => ['required', 'string', 'max:255'],
            'resume' => ['prohibited'],
            ...(! $this->user() ? [
                'password' => GoogleMemberAuth::pendingSignup($this) ? ['prohibited'] : ['required', 'string', SignupPasswordRules::rule(), 'confirmed'],
                'password_confirmation' => GoogleMemberAuth::pendingSignup($this) ? ['prohibited'] : ['required', 'string'],
                'legal_acceptance' => ['accepted'],
                'terms_version' => ['nullable', 'string', 'max:32'],
                'privacy_version' => ['nullable', 'string', 'max:32'],
            ] : []),
        ];
    }
}
