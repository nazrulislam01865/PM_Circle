<?php

namespace App\Http\Responses;

use Illuminate\Http\RedirectResponse;
use Illuminate\Validation\ValidationException;
use Laravel\Fortify\Contracts\FailedPasswordResetResponse;

final class InvalidRecoveryLinkResponse implements FailedPasswordResetResponse
{
    public const MESSAGE = 'This reset link is invalid or expired. Request a new one.';

    public function toResponse($request): RedirectResponse
    {
        $errors = ['email' => self::MESSAGE];
        if ($request->wantsJson()) {
            throw ValidationException::withMessages($errors);
        }

        return back()->withInput($request->only('email'))->withErrors($errors);
    }
}
