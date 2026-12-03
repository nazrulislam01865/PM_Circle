<?php

namespace App\Support;

final class SignupVerificationMode
{
    public const FIXED_CODE = '123456';

    /** Development shortcuts are never active outside local/test environments. */
    public static function current(): string
    {
        if (\App\Support\Onboarding\MobileVerification::required() && config('pmwaypoint.signup_verification_mode') === 'off') return 'email';
        if (! app()->environment(['local', 'testing'])) {
            return 'email';
        }

        $mode = config('pmwaypoint.signup_verification_mode', 'email');

        return in_array($mode, ['email', 'fixed', 'off'], true) ? $mode : 'email';
    }
}
