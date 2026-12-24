<?php

namespace App\Http\Middleware;

use App\Support\Admin\ModuleControl;
use App\Support\Admin\PageVisibility;
use App\Support\Admin\StaffAccess;
use Closure;
use Illuminate\Http\Request;
use Inertia\Inertia;
use Symfony\Component\HttpFoundation\Response;

final class EnforcePageVisibility
{
    /** Images that admin editing and moderation screens load from a module's public address. */
    private const STAFF_MEDIA = ['learning.editor-media.show', 'learning.courses.lesson.image', 'scenarios.cover',
        'posts.check-media', 'posts.private-media', 'posts.comments.media'];

    public function handle(Request $request, Closure $next): Response
    {
        // Only the administration area is exempt; public pages respect visibility for every role.
        if (\App\Support\ApplicationPath::matches($request, 'admin', 'admin/*')) {
            return $next($request);
        }
        $path = \App\Support\ApplicationPath::canonical('/'.ltrim($request->decodedPath(), '/'));
        // Avoid an availability cache lookup on unrelated authentication, AI and payment requests.
        $candidate = false;
        foreach ([...array_column(\App\Domain\Billing\Policies\FreeRelease::visibilityRules(), 'paths'), ...array_column(\App\Domain\Billing\Policies\FreeRelease::unfinishedVisibilityRules(), 'paths'), ...array_column(PageVisibility::PAGES, 2), ...array_column(ModuleControl::MODULES, 'paths')] as $paths) {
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
        // Staff must still be able to edit and moderate content while its module is off.
        if ($request->isMethodSafe() && $request->routeIs(...self::STAFF_MEDIA) && StaffAccess::active($request->user())) {
            return $next($request);
        }

        if ($request->expectsJson() || ! $request->isMethodSafe()) {
            return response()->json(['message' => $blocked['reason'], 'code' => 'page_unavailable'], 503)
                ->header('Cache-Control', 'no-store');
        }
        // A direct URL/new tab receives a real 503 page with a reusable modal, not the hidden content.
        $request->attributes->set('page_unavailable', true);
        $response = Inertia::render('public/PageUnavailable', ['reason' => $blocked['reason'], 'signIn' => $blocked['signIn'] ?? false])->toResponse($request);
        $response->setStatusCode(503);
        $response->headers->set('Cache-Control', 'no-store, private');
        $response->headers->set('X-Robots-Tag', 'noindex');
        return $response;
    }
}
