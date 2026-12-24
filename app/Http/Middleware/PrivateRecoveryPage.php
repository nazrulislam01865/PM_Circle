<?php

namespace App\Http\Middleware;

use App\Support\ApplicationPath;
use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

/** Recovery links deliberately carry a short-lived token; do not forward or cache it. */
final class PrivateRecoveryPage
{
    public function handle(Request $request, Closure $next): Response
    {
        $response = $next($request);
        if (ApplicationPath::matches($request, 'reset-password', 'reset-password/*', 'email/verify/*')) {
            $response->headers->set('Cache-Control', 'no-store, private');
            $response->headers->set('Referrer-Policy', 'no-referrer');
        }

        return $response;
    }
}
