<?php

namespace App\Http\Controllers\Dashboard;

use App\Domain\Billing\Queries\ModuleAccess;
use App\Domain\Community\Queries\GrowthConversations;
use App\Domain\Dashboard\Queries\DashboardOverview;
use App\Domain\Growth\GrowthWorkspace;
use App\Domain\Identity\Services\ProfileCompleteness;
use App\Models\Post;
use App\Models\User;
use App\Http\Controllers\Controller;
use App\Support\Admin\PageVisibility;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;
use Inertia\Inertia;
use Inertia\Response;

final class DashboardController extends Controller
{
    public function __invoke(Request $request, DashboardOverview $overview): Response|\Symfony\Component\HttpFoundation\Response
    {
        if ($request->user()->onboarding_step < 3) {
            return to_route('join.profile');
        }

        // Home is the signed-in dashboard. Only an explicit Growth link opens My Growth.
        if ($request->filled('growth') && $request->query('view') !== 'community' && ! $request->hasAny(['tab', 'private_before', 'demo_plan'])
            && (! $request->header('X-Inertia-Partial-Data') || $request->header('X-Inertia-Partial-Component') === 'account/Growth')) {
            $filters = $request->validate([
                'growth' => ['sometimes', 'in:overview,activity,progress,saved,milestones'],
                'period' => ['sometimes', 'in:week,month,all'],
                'kind' => ['sometimes', 'in:challenge,news,community,insight,course'],
                'page' => ['sometimes', 'integer', 'min:1', 'max:100000'],
            ]);
            $member = $request->user();
            return Inertia::render('account/Growth', [
                'workspace' => fn () => app(GrowthWorkspace::class)->view($member, $filters),
                'member' => fn () => ['name' => $member->name, 'completion' => $this->profileCompletion($member)],
            ])->toResponse($request)->header('Cache-Control', 'private, no-store');
        }

        $validated = $request->validate([
            'demo_plan' => ['nullable', 'in:free,premium,pro'],
            'tab' => ['nullable', 'in:all,for-you,following,mine,saved,hidden,private,restricted'],
            'private_before' => ['nullable', 'integer', 'min:1'],
            // The same conversation filters as the Community page.
            'topic' => ['nullable', Rule::in(['All', ...GrowthConversations::LEGACY, ...GrowthConversations::FORMATS])],
            'tag' => ['nullable', 'string', 'max:80'],
            'sort' => ['nullable', 'in:newest,liked'],
            'search' => ['nullable', 'string', 'max:80'],
        ]);
        $filters = array_intersect_key($validated, array_flip(['topic', 'tag', 'sort', 'search']));

        $user = $request->user();
        $rawTab = ($validated['tab'] ?? 'all') === 'for-you' ? 'all' : ($validated['tab'] ?? 'all');
        $tab = $rawTab === 'restricted' ? 'private' : $rawTab;
        $before = $tab === 'private' && isset($validated['private_before']) ? (int) $validated['private_before'] : null;
        $communityVisible = PageVisibility::available('/community');
        if (config('community.progressive_dashboard_enabled')) {
            // Memoize the plan only within this request, and only if needed.
            $actualPlan = null;
            $plan = function () use ($user, &$actualPlan): string {
                return $actualPlan ??= app(\App\Domain\Billing\Queries\CurrentMemberPlan::class)->code($user);
            };
            return Inertia::render('account/Dashboard', [
                // This feed supplies its own identity. Other dashboard views still need the shared shell.
                'memberShell' => null,
                'dashboard' => fn () => $overview->identity($user, $validated['demo_plan'] ?? null, $plan()),
                'feed' => fn () => $communityVisible ? $overview->feed($user, $tab, filters: $filters) : null,
                'growthTopics' => fn () => $communityVisible ? GrowthConversations::topics() : [],
                'growthFormats' => GrowthConversations::FORMATS,
                'drafts' => fn () => $communityVisible ? Post::draftsFor($user->id) : [],
                'postChecks' => fn () => $communityVisible ? $overview->checks($user, $before) : null,
                'feedScopeCounts' => fn () => $communityVisible ? $overview->scopeCounts($user) : null,
                'statistics' => Inertia::defer(fn () => $this->displaySummary(fn () => $overview->statistics($user, $plan())), 'dashboard-summary'),
                'planUsage' => Inertia::defer(fn () => $this->displaySummary(fn () => $overview->planUsage($user, $plan())), 'dashboard-summary'),
                'flashStatus' => fn () => $request->session()->get('status'),
            ]);
        }

        return Inertia::render('account/Dashboard', [
            ...$overview->forMember(
                $request->user(),
                $validated['demo_plan'] ?? null,
                $tab,
                privateBefore: $before,
                includeCommunity: $communityVisible,
                filters: $filters,
            ),
            'growthTopics' => $communityVisible ? GrowthConversations::topics() : [],
            'growthFormats' => GrowthConversations::FORMATS,
            'drafts' => $communityVisible ? Post::draftsFor($user->id) : [],
            'flashStatus' => $request->session()->get('status'),
        ]);
    }
    private function profileCompletion(User $user): ?int
    {
        try {
            if (PageVisibility::available('/settings/profile') && ModuleAccess::memberEnabled($user, 'profile')) {
                return app(ProfileCompleteness::class)->profilePercentage($user);
            }
        } catch (\Throwable $exception) {
            report($exception);
        }

        return null;
    }

    private function displaySummary(callable $load): ?array
    {
        try {
            return $load();
        } catch (\Throwable $exception) {
            report($exception);
            return null;
        }
    }
}
