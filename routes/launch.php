<?php

use App\Http\Controllers\PublicSite\ComingSoonController;
use App\Http\Middleware\AuthenticateMemberSession;
use App\Http\Middleware\EnforcePageVisibility;
use App\Http\Middleware\HandleAppearance;
use App\Http\Middleware\HandleInertiaRequests;
use Illuminate\Http\Middleware\AddLinkHeadersForPreloadedAssets;
use Illuminate\Support\Facades\Route;

// Keep standard web cookies, sessions, CSRF and validation. Only exclude the
// application-specific layout/navigation middleware from this isolated page.
Route::name('launch.')
    ->withoutMiddleware([
        AuthenticateMemberSession::class,
        HandleAppearance::class,
        HandleInertiaRequests::class,
        EnforcePageVisibility::class,
        AddLinkHeadersForPreloadedAssets::class,
    ])
    ->group(function (): void {
        Route::get(config('launch.enabled') ? '/' : '/coming-soon', [ComingSoonController::class, 'index'])->name('index');
        if (config('launch.enabled')) {
            Route::redirect('/coming-soon', '/', 302)->name('preview');
        }
        Route::post('/coming-soon/subscribe', [ComingSoonController::class, 'subscribe'])
            ->middleware('throttle:5,10,launch-subscribe:')
            ->name('subscribe');
    });
