<?php

namespace App\Support\Onboarding;

use Illuminate\Http\Request;

final class MobileVerification
{
    public static function required(): bool
    {
        return (bool) config('pmwaypoint.signup_mobile_verification');
    }

    public static function verifiedPhone(Request $request, string $email): ?string
    {
        $verified = $request->session()->get('signup_verified_mobile');
        return is_array($verified) && ($verified['email'] ?? null) === $email
            && ($verified['expires_at'] ?? 0) > time() && is_string($verified['phone'] ?? null) && preg_match('/^\+8801[3-9][0-9]{8}$/D', $verified['phone']) ? $verified['phone'] : null;
    }
}
