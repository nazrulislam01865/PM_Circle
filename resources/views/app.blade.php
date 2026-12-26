<!DOCTYPE html>
@php
    // Scope by page/URL, never by viewer role. An admin previewing a public page
    // sees the public theme; the admin workspace and its login retain their design.
    $component = (string) ($page['component'] ?? '');
    $frontendBrand = $component !== '' && !str_starts_with($component, 'admin/')
        && $component !== 'auth/admin-login' && !str_starts_with($component, 'errors/')
        && !\App\Support\ApplicationPath::matches(request(), 'admin', 'admin/*');
    // The administration area and its login stay in English.
    $pageLanguage = str_starts_with($component, 'admin/') || $component === 'auth/admin-login' ? 'en' : \App\Support\PageLanguage::current(request());
@endphp
<html @if($frontendBrand) data-pm-brand="growth" @endif lang="{{ $pageLanguage }}" data-appearance="{{ $appearance ?? 'light' }}" @class(['dark' => ($appearance ?? 'light') == 'dark'])>
    <head>
        <meta charset="utf-8">
        <meta name="viewport" content="width=device-width, initial-scale=1">
        <meta name="csrf-token" content="{{ csrf_token() }}">
        <meta name="pm-application-prefix" content="{{ \App\Support\ApplicationPath::prefix() }}">
        @if(config('launch.enabled'))<meta name="robots" content="noindex, nofollow">@endif

        {{-- Resolve the same saved browser mode before CSS or React renders. --}}
        <script>
            (function () {
                const root = document.documentElement;
                const valid = value => ['light', 'dark', 'system'].includes(value);
                let mode = valid(root.dataset.appearance) ? root.dataset.appearance : 'light';
                try {
                    const stored = localStorage.getItem('appearance');
                    if (valid(stored)) mode = stored;
                } catch { /* Cookie remains the fallback. */ }
                root.dataset.appearance = mode;
                root.classList.toggle('dark', mode === 'dark' || (mode === 'system' && window.matchMedia('(prefers-color-scheme: dark)').matches));
            })();
        </script>
        <style>
            html { background-color: #f4f8fc; color-scheme: light; }
            @media screen { html.dark { background-color: #111e30; color-scheme: dark; } html.dark[data-pm-brand="growth"] { background-color: #191624; } }
        </style>

        @php
            $branding = \App\Support\Admin\SiteBranding::load();
        @endphp
        <link id="site-favicon" rel="icon" href="{{ $branding['favicon_url'] }}" sizes="any">
        <link id="site-apple-icon" rel="apple-touch-icon" href="{{ $branding['apple_icon_url'] }}">

        {{-- Admin still uses the original Inter face. Frontend UI uses locally hosted Growth fonts. --}}
        <link rel="preconnect" href="https://fonts.googleapis.com">
        <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
        <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;600;700&display=swap" rel="stylesheet">

        @fonts

        @viteReactRefresh
        {{-- Module scripts run in order, so the dictionary is ready before any page text is read. --}}
        @if($pageLanguage !== 'en')
            @vite("resources/js/i18n/{$pageLanguage}.ts")
        @endif
        {{-- Only the initial anonymous homepage may use the smaller projection. The resolver
             awaits the full stylesheet before resolving any other page. Keep Vite HMR unchanged. --}}
        @php
            $homepageCssUrl = null;
            if (config('homepage-frontend.optimized_css') && ($page['component'] ?? null) === 'public/Home' && !auth()->check() && !\Illuminate\Support\Facades\Vite::isRunningHot()) {
                try {
                    $homepageCssUrl = \Illuminate\Support\Facades\Vite::asset('resources/css/homepage.css');
                } catch (\Illuminate\Foundation\ViteException $exception) {
                    // Older build: retain the existing full stylesheet.
                }
            }
        @endphp
        @if($homepageCssUrl)
            <meta name="pm-homepage-full-css" content="{{ \Illuminate\Support\Facades\Vite::asset('resources/css/app.css') }}" data-guest-css="{{ $homepageCssUrl }}">
            @vite(['resources/css/homepage.css', 'resources/js/app.tsx', "resources/js/pages/{$page['component']}.tsx"])
        @else
            @vite(['resources/css/app.css', 'resources/js/app.tsx', "resources/js/pages/{$page['component']}.tsx"])
        @endif
        @php($share = \App\Support\PublicShareMetadata::forPage(request(), $page ?? []))
        @if($share)
            <link rel="canonical" href="{{ $share['url'] }}">
            <meta property="og:title" content="{{ $share['title'] }}">
            <meta property="og:description" content="{{ $share['description'] }}">
            <meta property="og:url" content="{{ $share['url'] }}">
            <meta property="og:image" content="{{ $share['image'] }}">
            <meta property="og:type" content="{{ $share['type'] }}">
            <meta name="twitter:card" content="summary">
            <meta name="twitter:title" content="{{ $share['title'] }}">
            <meta name="twitter:description" content="{{ $share['description'] }}">
            <meta name="twitter:image" content="{{ $share['image'] }}">
        @endif
        <x-inertia::head>
            <title>{{ $share['title'] ?? config('app.name', 'Laravel') }}</title>
        </x-inertia::head>
    </head>
    <body class="font-sans antialiased">
        @include('initial-loading')
        <x-inertia::app />
    </body>
</html>
