{{-- Only emitted with the initial HTML, using the same static layouts as Inertia navigation. --}}
@php
    $skeletonDefinitions = json_decode(file_get_contents(resource_path('js/components/loading/layouts.json')), true);
    $skeletonComponent = $page['component'] ?? '';
    $skeletonLayout = $skeletonDefinitions['pages'][$skeletonComponent] ?? 'empty';
    if ($skeletonComponent === 'settings/profile') {
        $skeletonLayout = match (request()->query('tab')) {
            'edit' => 'profile-editor',
            'assistant' => 'resume',
            default => $skeletonLayout,
        };
    }
    $skeletonUser = $page['props']['auth']['user'] ?? null;
    $skeletonRail = str_starts_with($skeletonComponent, 'admin/') || (
        !str_starts_with($skeletonComponent, 'auth/') && $skeletonComponent !== 'exam/Take' &&
        $skeletonUser && !($skeletonUser['is_admin'] ?? false) && ($skeletonUser['onboarding_step'] ?? 0) >= 3
    );
    $renderSkeleton = function ($shape) use (&$renderSkeleton, $skeletonDefinitions) {
        if (is_string($shape) && str_starts_with($shape, '@')) {
            return $renderSkeleton($skeletonDefinitions['fragments'][substr($shape, 1)]);
        }
        [$classes, $children] = is_array($shape) ? $shape : [$shape, []];
        $classes = implode(' ', array_map(fn ($name) => 'pm-sk-'.$name, explode(' ', $classes)));
        return '<div class="'.e($classes).'">'.implode('', array_map($renderSkeleton, $children)).'</div>';
    };
@endphp
<div id="pm-initial-loading" style="display: none">
    <span class="pm-sk-status" role="status">Loading page</span>
    <div class="pm-sk-boot-header" aria-hidden="true">
        <div class="pm-sk-heading pm-sk-w20"></div>
        <div class="pm-sk-grow"></div>
        @foreach(range(1, 4) as $item)<div class="pm-sk-tab"></div>@endforeach
        <div class="pm-sk-avatar"></div>
    </div>
    <div class="pm-sk-boot-shell">
        @if($skeletonRail)
            <div class="pm-sk-boot-rail" aria-hidden="true">
                @foreach(range(1, 9) as $item)<div class="pm-sk-row"><div class="pm-sk-square pm-sk-small"></div><div class="pm-sk-line pm-sk-grow"></div></div>@endforeach
            </div>
        @endif
        <div class="pm-sk-boot-content">
            <div class="pm-sk-layout" aria-hidden="true" data-skeleton="{{ $skeletonLayout }}">
                {!! $renderSkeleton($skeletonDefinitions['layouts'][$skeletonLayout]) !!}
            </div>
            <p class="pm-sk-boot-retry">Still loading? <a href="{{ request()->fullUrl() }}">Reload page</a></p>
        </div>
    </div>
</div>
<noscript><style>#pm-initial-loading { display: none !important; }</style><p>JavaScript is required to use PMwaypoint.</p></noscript>
