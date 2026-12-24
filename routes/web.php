<?php

use App\Support\ApplicationPath;
use Illuminate\Support\Facades\Route;

require __DIR__.'/launch.php';

// Only the application is mounted below /home. Named routes, bindings and middleware stay intact.
Route::prefix(trim(ApplicationPath::prefix(), '/'))
    ->group(base_path('routes/application.php'));

// Canonical, public-only search-index endpoint stays at the domain root.
Route::get('/sitemap.xml', \App\Http\Controllers\PublicSite\SitemapController::class);

// Stable machine endpoints are deliberately not moved: provider callbacks and passkey discovery
// are not browser navigation pages. Keep existing verification/middleware unchanged.
// One shared endpoint for membership and AI events. A verified provider adapter is mandatory; default rejects.
Route::post('/webhooks/payments/{provider}',
    [\App\Http\Controllers\Billing\AiCreditCheckoutController::class, 'webhook'])
    ->middleware('throttle:30,1')->where('provider', 'bkash|nagad|sslcommerz')
    ->name('webhooks.ai-payments');

Route::get('.well-known/passkey-endpoints', function () {
    return response()->json([
        'enroll' => route('security.edit'),
        'manage' => route('security.edit'),
    ]);
})->name('well-known.passkeys');
