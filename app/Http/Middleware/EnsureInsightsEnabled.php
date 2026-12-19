<?php

namespace App\Http\Middleware;

use App\Support\ApplicationPath;
use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

/** Retires the Insights module in favour of Newsroom without deleting its routes, articles or settings. */
final class EnsureInsightsEnabled
{
    private const PUBLIC = ['insights', 'insights/*', 'pm-trends', 'pm-trends/*'];

    private const ADMIN = [
        'admin/insight-reports', 'admin/insight-reports/*', 'admin/trend-reports', 'admin/trend-reports/*',
        'admin/ai/insights', 'admin/ai/insights/*', 'admin/ai/career-trends', 'admin/ai/career-trends/*',
        'admin/public-pages/insights', 'admin/public-pages/insights/*', 'admin/public-pages/trends', 'admin/public-pages/trends/*',
        'admin/ai/editorial/trends', 'admin/ai/editorial/trend-sources',
    ];

    public function handle(Request $request, Closure $next): Response
    {
        if (config('insights.enabled')) {
            return $next($request);
        }
        $admin = ApplicationPath::matches($request, ...self::ADMIN);
        if (! $admin && ! ApplicationPath::matches($request, ...self::PUBLIC)) {
            return $next($request);
        }

        // Only page visits are redirected. Data requests, changes and cover images no longer exist.
        abort_if(! $request->isMethodSafe() || $request->expectsJson() || str_ends_with($request->path(), '.webp'), 404, 'Insights has been replaced by Newsroom.');

        // Temporary, so browsers do not remember it if the module is switched on again.
        return redirect(ApplicationPath::url($admin ? '/admin/newsletter' : '/newsroom'), 302);
    }
}
