<?php

namespace App\Http\Middleware;

use Illuminate\Http\Request;
use Inertia\Middleware;

class HandleInertiaRequests extends Middleware
{
    /**
     * The root template that's loaded on the first page visit.
     *
     * @see https://inertiajs.com/server-side-setup#root-template
     *
     * @var string
     */
    protected $rootView = 'app';

    /**
     * Determines the current asset version.
     *
     * @see https://inertiajs.com/asset-versioning
     */
    public function version(Request $request): ?string
    {
        return parent::version($request);
    }

    /**
     * Define the props that are shared by default.
     *
     * @see https://inertiajs.com/shared-data
     *
     * @return array<string, mixed>
     */
    public function share(Request $request): array
    {
        // Server rendering has no dictionary. It would send English and the browser would redraw it in Bangla.
        \Inertia\Inertia::disableSsr(fn () => ! config('inertia.ssr.enabled', true) || \App\Support\PageLanguage::current($request) !== config('translation.source'));

        // Member navigation is shared on all signed-in pages, including public URLs.
        // Lazy evaluation avoids the dashboard projection for guests and administrators.

        return [
            ...parent::share($request),
            'name' => config('app.name'),
            'language' => \Inertia\Inertia::always(fn () => \App\Support\PageLanguage::current($request)),
            'branding' => \Inertia\Inertia::always(fn () => \App\Support\Admin\SiteBranding::load()),
            'profileResumeImportsVisible' => (bool) config('pmwaypoint.profile_resume_imports_visible', false),
            'growthNewsroomEnabled' => (bool) config('newsletter.enabled'),
            'emailVerificationRequired' => config('pmwaypoint.email_verification_required'),
            'pageVisibility' => \Inertia\Inertia::always(fn () => \App\Support\ApplicationPath::matches($request, 'admin', 'admin/*') ? [] : \App\Support\Admin\PageVisibility::rules()),
            'siteNavigation' => fn () => \App\Support\ApplicationPath::matches($request, 'admin', 'admin/*') || ($request->routeIs('home') && (! $request->user() || $request->user()->is_admin)) ? null : \App\Support\Admin\SiteNavigation::links(),
            'siteFooter' => fn () => \App\Support\ApplicationPath::matches($request, 'admin', 'admin/*') ? null : \App\Support\Exam\PmpPublicContent::load()['footer'],
            'reactionIcons' => fn () => \App\Support\ApplicationPath::matches($request, 'admin', 'admin/*') ? [] : \App\Support\Community\ReactionIconCatalog::urls(),
            'reactionDefinitions' => fn () => \App\Support\ApplicationPath::matches($request, 'admin', 'admin/*') ? [] : \App\Support\Community\ReactionIconCatalog::definitions(),
            // One cached, admin-configured offer shared by all guest and member headers.
            // Do not issue individual coupons here; the reward itself remains member-scoped.
            'rewardPromotion' => fn () => \App\Support\ApplicationPath::matches($request, 'admin', 'admin/*') || $request->user()?->is_admin === true
                ? null : app(\App\Domain\Billing\Services\ProfileCompletionRewardService::class)->publicPromotion(),
            'adminAccess' => \Inertia\Inertia::always(fn () => \App\Support\Admin\StaffAccess::shared($request->user())),
            'auth' => [
                'user' => $request->user() ? [
                    ...$request->user()->only(['id', 'name', 'email', 'email_verified_at', 'onboarding_step', 'created_at', 'updated_at']),
                    'is_admin' => (bool) $request->user()->is_admin,
                    'avatar_path' => $request->user()->is_admin ? null : $request->user()->loadMissing('profile')->profile?->avatar_path,
                    'avatar' => $request->user()->is_admin ? null : $request->user()->profile?->avatar_path,
                    'settings' => [
                        'anonymous_by_default' => (bool) ($request->user()->account_preferences['anon'] ?? false),
                        'playback_speed' => $request->user()->account_preferences['speed'] ?? '1×',
                        'notification_locale' => ($request->user()->account_preferences['language'] ?? 'English') === 'বাংলা' ? 'bn-BD' : 'en-BD',
                        'notification_timezone' => $request->user()->account_preferences['timezone'] ?? 'Asia/Dhaka',
                        'notification_clock' => $request->user()->account_preferences['clock'] ?? '12-hour',
                        'show_captions' => (bool) ($request->user()->account_preferences['captions'] ?? true),
                        'study_goal' => $request->user()->account_preferences['goal'] ?? '3 hours',
                        'learning_interest' => $request->user()->account_preferences['interest'] ?? 'Project management',
                        'exam_default_view' => $request->user()->account_preferences['examMode'] ?? 'Timed exam',
                        'show_rationales' => (bool) ($request->user()->account_preferences['rationales'] ?? true),
                        'warn_low_balance' => (bool) ($request->user()->account_preferences['lowBalance'] ?? true),
                    ],
                ] : null,
            ],
            'notificationRealtime' => fn () => $request->user() && ! $request->user()->is_admin ? [
                'pusher' => config('broadcasting.connections.pusher.key') ? [
                    'key' => config('broadcasting.connections.pusher.key'),
                    'cluster' => config('broadcasting.connections.pusher.options.cluster'),
                ] : null,
                'reverb' => config('broadcasting.connections.reverb.key') ? [
                    'key' => config('broadcasting.connections.reverb.key'),
                    'host' => config('notifications.reverb_public_host'),
                    'port' => config('notifications.reverb_public_port'),
                    'secure' => config('notifications.reverb_public_secure'),
                ] : null,
            ] : null,
            'memberShell' => fn () => ! $request->attributes->get('page_unavailable') && $request->user()
                && $request->user()->is_admin !== true && $request->user()->onboarding_step >= 3
                ? app(\App\Domain\Dashboard\Queries\MemberShell::class)->forMember($request->user()) : null,
            'exploreMenu' => fn () => \App\Support\ApplicationPath::matches($request, 'admin', 'admin/*')
                ? null : \App\Support\Admin\PublicPageContent::load('explore-menu'),
            'sidebarOpen' => ! $request->hasCookie('sidebar_state') || $request->cookie('sidebar_state') === 'true',
        ];
    }
}
