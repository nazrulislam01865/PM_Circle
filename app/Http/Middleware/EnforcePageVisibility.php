<?php

namespace App\Http\Middleware;

use App\Support\Admin\PageVisibility;
use Closure;
use Illuminate\Http\Request;
use Inertia\Inertia;
use Symfony\Component\HttpFoundation\Response;

final class EnforcePageVisibility
{
    public function handle(Request $request, Closure $next): Response
    {
        // Only the administration area is exempt; public pages respect visibility for every role.
        if (\App\Support\ApplicationPath::matches($request, 'admin', 'admin/*')) {
            return $next($request);
        }
        $path = \App\Support\ApplicationPath::canonical('/'.ltrim($request->decodedPath(), '/'));
        // Avoid an availability cache lookup on unrelated authentication, AI and payment requests.
        $candidate = false;
        foreach (PageVisibility::PAGES as [, , $paths]) {
            foreach ($paths as $pattern) {
                if (PageVisibility::matches($pattern, $path, $request->query())) {
                    $candidate = true;
                    break 2;
                }
            }
        }
        if (! $candidate || ! ($blocked = PageVisibility::blocked(PageVisibility::rules(), $path, $request->query()))) {
            return $next($request);
        }

        if ($request->expectsJson() || ! $request->isMethodSafe()) {
            return response()->json(['message' => $blocked['reason'], 'code' => 'page_unavailable'], 503)
                ->header('Cache-Control', 'no-store');
        }
        // A direct URL/new tab receives a real 503 page with a reusable modal, not the hidden content.
        $request->attributes->set('page_unavailable', true);
        $response = Inertia::render('public/PageUnavailable', ['reason' => $blocked['reason']])->toResponse($request);
        $response->setStatusCode(503);
        $response->headers->set('Cache-Control', 'no-store, private');
        $response->headers->set('X-Robots-Tag', 'noindex');
        return $response;
    }
}
