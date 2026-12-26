<?php

namespace App\Http\Responses;

use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Laravel\Fortify\Contracts\LoginResponse;
use Laravel\Fortify\Contracts\TwoFactorLoginResponse;

/** Applies to password login and a completed Fortify two-factor challenge. */
final class RoleAwareLoginResponse implements LoginResponse, TwoFactorLoginResponse
{
    public function toResponse($request): RedirectResponse|JsonResponse
    {
        // Keep Fortify's existing JSON response for the shared MFA completion endpoint.
        if ($request->routeIs('two-factor.login.store') && $request->wantsJson()) {
            return new JsonResponse('', 204);
        }


        if ($request->user()?->is_admin === true) {
            // Admin sessions never enter the member dashboard, including when
            // a previous member URL was stored as the intended destination.
            $request->session()->forget('url.intended');

            return redirect()->route('admin.dashboard');
        }

        // Preserve existing member deep links but do not let an intended admin
        // URL send a newly authenticated member to the other account area.
        $intended = $request->session()->get('url.intended');
        $path = is_string($intended) ? parse_url($intended, PHP_URL_PATH) : null;
        if (is_string($path)) {
            $logical = \App\Support\ApplicationPath::canonical($path);
            if ($logical === '/admin' || str_starts_with($logical, '/admin/')
                || (config('launch.enabled') && ! \App\Support\ApplicationPath::isMounted($path))
                || (! config('launch.enabled') && \App\Support\ApplicationPath::isMounted($path))) {
                $request->session()->forget('url.intended');
            }
        }

        return redirect()->intended(route('dashboard'));
    }
}
