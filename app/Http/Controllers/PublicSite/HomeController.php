<?php

namespace App\Http\Controllers\PublicSite;

use App\Domain\Community\Queries\PostReactionSummary;
use App\Domain\Community\Services\EngagementStats;
use App\Domain\Identity\Services\MemberProfileAccess;
use App\Domain\Identity\Services\ProfileFieldPrivacy;
use App\Domain\Learning\Queries\DemoCourseCatalog;
use App\Http\Controllers\Admin\NewsletterController as Studio;
use App\Http\Controllers\Controller;
use App\Http\Controllers\Onboarding\OnboardingController;
use App\Models\CommunityEvent;
use App\Models\Post;
use App\Models\Scenario;
use App\Models\User;
use App\Services\Learning\CatalogSettings;
use App\Support\Admin\PageVisibility;
use App\Support\Admin\PublicPageContent;
use App\Support\Home\HomepagePresentation;
use App\Support\Home\PublicHomepageCache;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use Inertia\Inertia;
use Inertia\Response;

class HomeController extends Controller
{
    public function index(Request $request): Response|RedirectResponse
    {
        // The public homepage is for guests. Members should return to their
        // authenticated home even when an older link still points to "/".
        // Keep administrator access to the public site preview unchanged.
        $user = $request->user();
        if ($user && ! $user->is_admin && $user->status === 'active') {
            return to_route('dashboard');
        }

        $demo = app()->environment(['local', 'testing']) && config('pmwaypoint.demo_content_enabled');
        $homepage = HomepagePresentation::load($demo);
        $presentation = $homepage['presentation'];
        $pageDestinations = ['scenario' => '/daily-challenge', 'trends' => '/newsroom', 'community' => '/community', 'members' => '/members', 'courses' => '/learning', 'events' => '/events'];
        $rules = PageVisibility::rules();
        $visible = static fn (string $section): bool => $presentation[$section]['enabled']
            && PageVisibility::blocked($rules, $pageDestinations[$section]) === null;

        // Server-derived limits; no request input is used to generate cache keys.
        $courseLimit = (int) $presentation['courses']['limit'];
        $eventLimit = (int) $presentation['events']['limit'];
        $postLimit = (int) $presentation['community']['limit'];
        if (PublicHomepageCache::enabled()) {
            $courseLimit = max(1, min(12, $courseLimit));
            $eventLimit = max(1, min(6, $eventLimit));
            // Preserve older configured eight-post previews.
            $postLimit = max(1, min(8, $postLimit));
        }

        // Apply the growth design only to stock copy. Preserve editorial overrides.
        $defaults = HomepagePresentation::defaults();
        $hero = $presentation['hero']['slides'][0] ?? [];
        $original = collect($defaults['hero']['slides'])->firstWhere('photo', $hero['photo'] ?? null) ?? [];

        return Inertia::render('public/Home', [
            'heroOverrides' => (object) array_diff_assoc($hero, $original),
            'joinOverrides' => (object) array_diff_assoc($presentation['join'], $defaults['join']),
            'activity' => fn () => PublicHomepageCache::preview('posts', [1, 'activity-v1', $visible('scenario'), $visible('trends'), $visible('community'), config('newsletter.enabled')], fn () => [
                'challenges' => $visible('scenario') ? Scenario::query()->whereIn('status', ['published', 'closed'])->where('published_at', '<=', now())->count() : null,
                'stories' => $visible('trends') && config('newsletter.enabled') ? DB::table('newsletter_issues')->where('status', 'published')->where('published_at', '<=', now())->count() : null,
                'discussions' => $visible('community') ? Post::query()->notHiddenBy($user?->is_admin ? null : $user?->id)->where('posts.status', 'published')->where('posts.visibility', 'public')->count() : null,
            ]),
            'challenge' => fn () => $visible('scenario') ? $this->challenge($presentation['scenario']['featured_id'], $rules) : null,
            'stories' => fn () => $visible('trends') && config('newsletter.enabled') ? $this->stories($rules) : [],
            'newsEnabled' => (bool) config('newsletter.enabled'),
            'courses' => fn () => $visible('courses') ? PublicHomepageCache::preview('courses', [$courseLimit, 'lesson-count-v1'], fn () => app(DemoCourseCatalog::class)->all(null, $courseLimit)) : [],
            // Home can feature published cards while the learning module is closed.
            // Keep catalogue URLs, learner state and lesson content out of these previews.
            'coursePreviews' => function () use ($presentation, $rules, $courseLimit) {
                if (! $presentation['courses']['enabled'] || (PageVisibility::blocked($rules, '/learning')['key'] ?? null) !== 'module:courses') {
                    return [];
                }

                $limit = min(3, $courseLimit);
                $cards = PublicHomepageCache::preview('courses', [$limit, 'lesson-count-v1'], fn () => app(DemoCourseCatalog::class)->all(null, $limit));

                return array_map(static fn (array $card) => \Illuminate\Support\Arr::only($card, [
                    'title', 'summary', 'minutes', 'thumbnail', 'coverUrl', 'accessTier', 'lessonCount',
                ]), $cards);
            },
            'courseCardButton' => fn () => $visible('courses') ? app(CatalogSettings::class)->get()['detail_button'] : null,
            'events' => fn () => $visible('events') ? $this->events($eventLimit) : [],
            'content' => $presentation,
            'isDemo' => $demo,
            'posts' => fn () => $visible('community') ? PublicHomepageCache::preview('posts', [$postLimit, EngagementStats::typeReadsEnabled()], fn () => $this->posts($user, $postLimit)->toArray()) : [],
            'members' => fn () => $visible('members') ? PublicHomepageCache::preview('identity', [$presentation['members']['featured_ids'], $demo, $homepage['demo_emails']], fn () => $this->members($user, $presentation['members']['featured_ids'], $demo, $homepage['demo_emails'])->all()) : [],
        ]);
    }

    // These public projections depend on visibility configuration. Limit publication lag
    // because scenario and newsletter writes have no homepage generation of their own.
    private function challenge(?int $featured, array $rules): ?array
    {
        $result = PublicHomepageCache::preview('configuration', ['challenge-v2', $featured, now('Asia/Dhaka')->toDateString()], function () use ($featured, $rules) {
            $today = now('Asia/Dhaka')->toDateString();
            $item = Scenario::query()->where('status', 'published')->where('published_at', '<=', now())
                ->where(fn ($q) => $q->whereNull('expires_at')->orWhere('expires_at', '>', now()))
                ->when($featured, fn ($q) => $q->whereKey($featured))
                ->orderByRaw('case when daily_slot = ? then 0 else 1 end', [$today])
                ->latest('published_at')->latest('id')->first(['id', 'slug', 'title', 'summary', 'minutes', 'daily_slot', 'published_at', 'cover_image_path']);
            if (! $item || PageVisibility::blocked($rules, '/scenarios/'.$item->slug)) {
                return [];
            }

            return ['expires' => $item->expires_at?->getTimestamp(), 'card' => [
                ...$item->only(['slug', 'title', 'summary', 'minutes']),
                'date' => $item->published_at->format('M j'),
                'today' => $item->daily_slot === $today || (! $item->daily_slot && $item->published_at->isToday()),
                'cover' => $item->cover_image_path ? '/scenarios/'.$item->id.'/cover/'.basename($item->cover_image_path) : null,
            ]];
        }, static fn (array $data) => min(now()->addMinute()->timestamp, $data['expires'] ?? PHP_INT_MAX));

        return $result['card'] ?? null;
    }

    private function stories(array $rules): array
    {
        return PublicHomepageCache::preview('configuration', ['stories-v2'], fn () => DB::table('newsletter_issues')->where('status', 'published')->where('published_at', '<=', now())
            ->latest('published_at')->latest('id')->limit(4)
            ->get(['slug', 'title', 'category', 'summary', 'body_markdown', 'published_at', 'cover_status', 'cover_path', 'hero_style', 'hero_alt'])
            ->reject(fn ($issue) => PageVisibility::blocked($rules, '/newsroom/'.$issue->slug))
            ->map(fn ($issue) => [
                'slug' => $issue->slug, 'title' => $issue->title, 'category' => $issue->category,
                'summary' => $issue->summary,
                'minutes' => $issue->body_markdown ? (int) ceil(count(preg_split('/\s+/u', trim($issue->body_markdown), -1, PREG_SPLIT_NO_EMPTY)) / 200) : null,
                'date' => date('M j', strtotime($issue->published_at)), 'alt' => $issue->hero_alt,
                'cover' => Studio::coverUrl($issue, '/newsroom/'.$issue->slug.'/cover'),
            ])->values()->all(), static fn () => now()->addMinute()->timestamp);
    }

    private function events(int $limit): array
    {
        $result = PublicHomepageCache::preview('events', [$limit], static function () use ($limit): array {
            $events = CommunityEvent::query()->published()->upcoming()->orderBy('starts_at')->orderBy('id')
                ->limit($limit)->get(CommunityEvent::listingColumns());

            return [
                'cards' => $events->map(fn (CommunityEvent $event) => $event->listingData())->all(),
                'deadline' => $events->first()?->starts_at?->getTimestamp(),
            ];
        }, static fn (array $value) => $value['deadline']);

        return $result['cards'] ?? [];
    }

    private function posts(?User $viewer, int $limit): Collection
    {
        $viewerId = $viewer?->is_admin === true ? null : $viewer?->id;
        // Only the complete type projection can supply all engagement totals.
        $projectionReads = EngagementStats::typeReadsEnabled();
        $posts = Post::query()->notHiddenBy($viewerId)->where('posts.status', 'published')->where('posts.visibility', 'public')
            ->select(['posts.id', 'posts.author_id', 'posts.title', 'posts.body', 'posts.image_path', 'posts.is_anonymous', 'posts.topic', 'posts.ai_generated', 'posts.published_at'])
            ->with([
                'author:id,name,status,is_admin,email_verified_at',
                'author.profile:id,user_id,role,avatar_path,visibility,field_visibility',
            ])
            ->when(! $projectionReads, fn ($query) => $query->withCount(['comments' => fn ($query) => $query->visible()]))
            ->when($viewerId, fn ($query) => $query->addSelect([
                'viewer_reaction' => DB::table('post_reactions')->select('type')
                    ->whereColumn('post_id', 'posts.id')->where('user_id', $viewerId)->limit(1),
            ]))
            ->latest('posts.published_at')->orderByDesc('posts.id')->limit($limit)->get();
        PostReactionSummary::attach($posts, deriveExactTotals: true);
        $posts->each(function (Post $post) use ($viewer, $viewerId): void {
            $post->setAttribute('viewer_is_author', $viewerId !== null && $post->author_id === $viewerId);
            MemberProfileAccess::decorateAuthor($post->author, $viewer);
            $post->anonymizeForPublic();
        });

        return $posts;
    }

    private function members(?User $viewer, array $featuredMembers, bool $demo, array $demoEmails): Collection
    {
        $demoSelection = $demo && $featuredMembers === [];
        $members = User::query()
            ->where('is_admin', false)
            ->where('status', 'active')
            ->when(config('pmwaypoint.email_verification_required'), fn ($query) => $query->whereNotNull('email_verified_at'))
            ->whereHas('profile', fn ($query) => $query->where('visibility', 'public'))
            ->when($featuredMembers !== [], fn ($query) => $query->whereIn('id', $featuredMembers))
            ->with(['profile' => fn ($query) => $query->where('visibility', 'public')->select('id', 'user_id', 'role', 'avatar_path', 'visibility', 'field_visibility')])
            ->when($demoSelection, fn ($query) => $query->whereIn('email', $demoEmails))
            ->latest('id')->limit(2)->get($demoSelection ? ['id', 'name', 'email'] : ['id', 'name']);
        if ($featuredMembers !== []) {
            $memberOrder = array_flip($featuredMembers);
            $members = $members->sortBy(fn (User $member) => $memberOrder[$member->id] ?? PHP_INT_MAX)->values();
        }
        if ($demoSelection) {
            $order = array_flip($demoEmails);
            $members = $members->sortBy(fn (User $member) => $order[$member->email] ?? PHP_INT_MAX)->values();
        }

        return $members->map(fn (User $member) => [
            'id' => $member->id,
            'name' => $member->profile && ProfileFieldPrivacy::visible($member->profile, 'full_name', $viewer, $member->id)
                ? $member->name : 'PMwaypoint member',
            'profile' => [
                'role' => $member->profile && ProfileFieldPrivacy::visible($member->profile, 'current_job_title', $viewer, $member->id)
                    ? $member->profile->role : null,
                'avatar_path' => $member->profile && ProfileFieldPrivacy::visible($member->profile, 'profile_photo_url', $viewer, $member->id)
                    ? $member->profile->avatar_path : null,
            ],
        ]);
    }

    public function pricing(OnboardingController $onboarding): Response
    {
        return Inertia::render('public/Pricing', ['plans' => $onboarding->catalog(), 'content' => PublicPageContent::membershipComparison()]);
    }
}
