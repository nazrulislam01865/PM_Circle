<?php

use App\Http\Middleware\HandleAppearance;
use App\Http\Middleware\HandleInertiaRequests;
use Illuminate\Foundation\Application;
use Illuminate\Foundation\Configuration\Exceptions;
use Illuminate\Foundation\Configuration\Middleware;
use Illuminate\Http\Middleware\AddLinkHeadersForPreloadedAssets;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response as SymfonyResponse;

return Application::configure(basePath: dirname(__DIR__))
    ->withRouting(
        web: __DIR__.'/../routes/web.php',
        commands: __DIR__.'/../routes/console.php',
        channels: __DIR__.'/../routes/channels.php',
        health: '/up',
    )
    ->withMiddleware(function (Middleware $middleware): void {
        // Payment callbacks use cryptographic gateway verification, not a browser CSRF session.
        $middleware->validateCsrfTokens(except: ['webhooks/payments/*']);
        // The destructive confirmation must match exactly, including whitespace.
        $middleware->trimStrings(except: [fn (Request $request) => \App\Support\ApplicationPath::matches($request, 'activity-log/history') || ($request->isMethod('DELETE') && preg_match('~^(posts/[^/]+|scenarios/[^/]+/responses/[^/]+)$~D', \App\Support\ApplicationPath::requestPath($request)) === 1)]);
        $middleware->append(\App\Http\Middleware\PrelaunchRobots::class);
        $middleware->encryptCookies(except: ['appearance', 'sidebar_state', \App\Support\PageLanguage::COOKIE]);
        $middleware->alias([
            'pm.onboarded' => \App\Http\Middleware\EnsureOnboarded::class,
            'pm.admin' => \App\Http\Middleware\EnsureAdministrator::class,
            'pm.member' => \App\Http\Middleware\EnsureMember::class,
        ]);

        // One session/guard per browser, but different entry points and destinations.
        $middleware->redirectTo(
            guests: fn (Request $request) => \App\Support\ApplicationPath::matches($request, 'admin', 'admin/*')
                ? route('admin.login') : route('login', $request->routeIs('dashboard') && $request->filled('growth')
                    ? ['continue' => 'growth'] : []),
            users: fn (Request $request) => $request->user()?->is_admin === true
                ? route('admin.dashboard') : route('dashboard'),
        );

        $middleware->web(append: [
            \App\Http\Middleware\PrivateRecoveryPage::class,
            \App\Http\Middleware\AuthenticateMemberSession::class,
            HandleAppearance::class,
            HandleInertiaRequests::class,
            \App\Http\Middleware\EnsureInsightsEnabled::class,
            \App\Http\Middleware\EnforcePageVisibility::class,
            AddLinkHeadersForPreloadedAssets::class,
        ]);
    })
    ->withExceptions(function (Exceptions $exceptions): void {
        $exceptions->dontFlash(['secret', 'code', 'recovery_code', 'token']);
        $exceptions->shouldRenderJsonWhen(
            fn (Request $request) => \App\Support\ApplicationPath::matches($request, 'api/*') || $request->expectsJson(),
        );

        // Preserve throttling; Inertia forms need inline errors rather than HTML 429 modals.
        $exceptions->respond(function (SymfonyResponse $response, \Throwable $exception, Request $request): SymfonyResponse {
            if ($response->getStatusCode() !== 429
                || ! in_array($request->method(), ['POST', 'PATCH', 'PUT'], true)
                || ! $request->hasHeader('X-Inertia')
                || $request->expectsJson()) {
                return \App\Support\ErrorPages::inertia($response, $request);
            }

            $retryAfter = max(1, (int) $response->headers->get('Retry-After', '60'));

            if ($request->routeIs('admin.ai-courses.outline.generate', 'admin.ai-courses.drafts.generate')) {
                $step = $request->routeIs('admin.ai-courses.outline.generate') ? 2 : 3;

                return redirect()->route('admin.ai-courses.workspace', ['draft' => $request->route('draft'), 'step' => $step], 303)
                    ->withErrors(['draft' => "You have reached the course generation request limit. Try again in {$retryAfter} seconds. This request did not start a job."])
                    ->header('Retry-After', (string) $retryAfter);
            }

            if (\App\Support\ApplicationPath::matches($request, 'events', 'events/*', 'admin/events', 'admin/events/*')) {
                $route = match ($request->route()?->getName()) {
                    'events.store' => route('events.create'),
                    'events.register', 'events.comments.store' => route('events.show', $request->route('slug')),
                    'admin.events.store' => route('admin.events.create'),
                    'admin.events.update' => route('admin.events.edit', $request->route('event')),
                    'admin.events.settings.update' => route('admin.events.settings'),
                    'admin.events.comments.moderate' => route('admin.events.participants', $request->route('event')),
                    default => route('admin.events.index'),
                };
                return redirect()->to($route, 303)->withErrors(['event' => "Too many event requests. Try again in {$retryAfter} seconds."]);
            }

            if (\App\Support\ApplicationPath::matches($request, 'settings/account/revoke-sessions')) {
                return redirect()->route('account-settings.edit', [], 303)->withErrors(['password' => "Too many attempts. Try again in {$retryAfter} seconds."]);
            }

            if (\App\Support\ApplicationPath::matches($request, 'settings/account') && $request->isMethod('PATCH')) {
                return redirect()->route('account-settings.edit', [], 303)->withErrors(['settings' => "Too many settings updates. Try again in {$retryAfter} seconds."]);
            }

            if (! $request->isMethod('POST')) {
                return \App\Support\ErrorPages::inertia($response, $request);
            }

            if ($request->route()?->getName() === 'posts.store') {
                $destination = $request->input('return_to') === 'community' ? 'community.index' : 'dashboard';

                return redirect()->route($destination, [], 303)
                    ->withErrors(['body' => "Too many post requests. Try again in {$retryAfter} seconds."])
                    ->header('Retry-After', (string) $retryAfter);
            }

            if (\App\Support\ApplicationPath::matches($request, 'membership/temporary')) {
                return redirect()->route('membership.index', [], 303)
                    ->withErrors(['plan' => "Too many membership switch requests. Try again in {$retryAfter} seconds."]);
            }

            if (\App\Support\ApplicationPath::matches($request, 'help-center/requests')) {
                return redirect()->route('support.create', [], 303)
                    ->withErrors(['subject' => "Too many support requests. Try again in {$retryAfter} seconds."]);
            }

            if (\App\Support\ApplicationPath::matches($request, 'admin/support-requests/*') && $request->route('ticket')) {
                return redirect()->route('admin.support.show', $request->route('ticket'), 303)
                    ->withErrors(['body' => "Too many updates. Try again in {$retryAfter} seconds."]);
            }

            if (\App\Support\ApplicationPath::matches($request, 'admin/ai/daily-challenge/generate')) {
                return redirect()->route('admin.ai.daily-challenge.index')
                    ->withErrors(['date' => "Too many generation requests. Try again in {$retryAfter} seconds."]);
            }

            return \App\Support\ErrorPages::inertia($response, $request);
        });
    })->create();

