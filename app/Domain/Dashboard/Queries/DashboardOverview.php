<?php

namespace App\Domain\Dashboard\Queries;

use App\Domain\Community\Queries\FeedQuery;
use App\Domain\Community\Queries\PostCheckFeed;
use App\Domain\Community\Queries\FeedTabAvailability;
use App\Models\User;
use App\Domain\AI\Services\MemberAiUsage;
use App\Domain\Billing\Queries\CurrentMemberPlan;
use App\Domain\Billing\Queries\MemberFeatureAccess;
use App\Domain\Billing\Services\ProfileCompletionRewardService;
use App\Domain\Identity\Services\ProfileCompleteness;

/** Independent read paths; demo figures never grant entitlements. */
final class DashboardOverview
{
    public function identity(User $user, ?string $previewPlan, string $actualPlan): array
    {
        $user->loadMissing('profile');
        $isDemo = app()->environment(['local', 'testing']) && config('pmwaypoint.demo_content_enabled');
        $preview = $isDemo && in_array($previewPlan, ['free', 'premium', 'pro'], true);
        $plan = $preview ? $previewPlan : ($actualPlan === 'plus' ? 'premium' : $actualPlan);
        $profile = $user->profile;
        $scores = app(ProfileCompleteness::class)->scores($user);

        return [
            'plan' => $plan, 'planName' => $preview ? ucfirst($previewPlan === 'premium' ? 'plus' : $previewPlan)
                : (\App\Models\Plan::query()->where('code', $actualPlan)->value('name') ?? ucfirst($actualPlan)), 'isDemo' => $isDemo, 'isPreview' => $preview,
            'featureAccess' => app(MemberFeatureAccess::class)->forPlan($actualPlan),
            'member' => ['id' => $user->getKey(), 'name' => $user->name, 'role' => $profile?->role,
                'avatar_path' => $profile?->avatar_path, 'completion' => $scores['profile']],
            'reward' => app(ProfileCompletionRewardService::class)->forMember($user, $scores['profile']),
            'scenario' => null,
            'virtualFeedEnabled' => (bool) config('pmwaypoint.virtual_feed_enabled', true),
            'boundedFeedEnabled' => (bool) config('community.bounded_feed_enabled'),
        ];
    }

    /** @param array{topic?: ?string, tag?: ?string, sort?: ?string, search?: ?string} $filters */
    public function feed(User $user, string $tab, ?FeedQuery $feed = null, array $filters = []): array
    {
        $topic = $filters['topic'] ?? 'All';
        $tag = $filters['tag'] ?? '';
        $sort = $filters['sort'] ?? 'newest';
        $search = $filters['search'] ?? '';
        $feed ??= app(FeedQuery::class);
        $page = $tab === 'private' ? ['data' => [], 'next_cursor' => null, 'previous_cursor' => null, 'has_more' => false] : $feed->page($tab, $topic, $search, $user, null, true, growthTag: $tag, growthSort: $sort);
        return [
            'posts' => $feed->dashboardPosts($page['data']),
            'feedPage' => ['next_cursor' => $page['next_cursor'], 'previous_cursor' => $page['previous_cursor'], 'has_more' => $page['has_more']],
            'feedTab' => $tab,
            'feedFilters' => ['topic' => $topic, 'tag' => $tag, 'sort' => $sort, 'search' => $search],
        ];
    }

    public function checks(User $user, ?int $before = null): array
    {
        return app(PostCheckFeed::class)->forMember($user->id, $before);
    }

    public function scopeCounts(User $user): array
    {
        return app(FeedTabAvailability::class)->forViewer($user);
    }

    public function planUsage(User $user, string $actualPlan): array
    {
        $examAccess = MemberFeatureAccess::allowsExamSimulator($actualPlan);
        $credits = app(MemberAiUsage::class)->summary($user, includeActivity: false);
        return ['plan' => $actualPlan, 'examAccess' => $examAccess,
            'creditsRemaining' => $credits['remaining']];
    }

    public function statistics(User $user, ?string $plan = null): array
    {
        return app(MemberDashboardStats::class)->forMember($user, $plan);
    }

    /** Compatibility path for phased rollout and existing callers. */
    public function forMember(User $user, ?string $previewPlan = null, string $feedTab = 'all', ?FeedQuery $feed = null, ?int $privateBefore = null, bool $includeCommunity = true, array $filters = []): array
    {
        $actualPlan = app(CurrentMemberPlan::class)->code($user);
        if (! $includeCommunity) {
            return ['dashboard' => [
                ...$this->identity($user, $previewPlan, $actualPlan),
                ...$this->statistics($user, $actualPlan),
                'planUsage' => $this->planUsage($user, $actualPlan),
            ]];
        }
        $checks = $this->checks($user, $privateBefore);
        return ['dashboard' => [
            ...$this->identity($user, $previewPlan, $actualPlan),
            ...$this->feed($user, $feedTab, $feed, $filters),
            ...$this->statistics($user, $actualPlan),
            'planUsage' => $this->planUsage($user, $actualPlan),
            'postChecks' => $checks,
            'feedScopeCounts' => [...$this->scopeCounts($user), 'private' => $checks['private_count']],
        ]];
    }
}
