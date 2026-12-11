<?php

namespace App\Http\Middleware;

use App\Support\ApplicationPath;
use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

final class PrelaunchRobots
{
    public function handle(Request $request, Closure $next): Response
    {
        $response = $next($request);
        if (config('launch.enabled') && ApplicationPath::isMounted($request->getPathInfo())) {
            $response->headers->set('X-Robots-Tag', 'noindex, nofollow');
        }

        return $response;
    }
}
