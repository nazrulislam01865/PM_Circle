<?php

namespace App\Http\Controllers\PublicSite;

use App\Http\Controllers\Controller;
use App\Http\Controllers\Onboarding\OnboardingController;
use App\Models\CommunityEvent;
use App\Support\Home\HomepagePresentation;
use App\Support\Home\PublicHomepageCache;
use App\Support\Admin\PublicPageContent;
use App\Support\Admin\PageVisibility;
use App\Domain\Community\Services\EngagementStats;
use App\Domain\Identity\Services\ProfileFieldPrivacy;
use App\Domain\Identity\Services\MemberProfileAccess;
use App\Domain\Community\Queries\PostReactionSummary;
use App\Domain\Learning\Queries\DemoCourseCatalog;
use App\Services\Learning\CatalogSettings;
use App\Models\Post;
use App\Models\User;
use Illuminate\Support\Facades\DB;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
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
        $pageDestinations = ['community' => '/community', 'members' => '/members', 'courses' => '/learning', 'events' => '/events'];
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

        return Inertia::render('public/Home', [
            'courses' => fn () => $visible('courses') ? PublicHomepageCache::preview('courses', [$courseLimit, 'lesson-count-v1'], fn () => app(DemoCourseCatalog::class)->all(null, $courseLimit)) : [],
            'courseCardButton' => fn () => $visible('courses') ? app(CatalogSettings::class)->get()['detail_button'] : null,
            'events' => fn () => $visible('events') ? $this->events($eventLimit) : [],
            'content' => $presentation,
            'isDemo' => $demo,
            'posts' => fn () => $visible('community') ? PublicHomepageCache::preview('posts', [$postLimit, EngagementStats::typeReadsEnabled()], fn () => $this->posts($user, $postLimit)->toArray()) : [],
            'members' => fn () => $visible('members') ? PublicHomepageCache::preview('identity', [$presentation['members']['featured_ids'], $demo, $homepage['demo_emails']], fn () => $this->members($user, $presentation['members']['featured_ids'], $demo, $homepage['demo_emails'])->all()) : [],
        ]);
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

    private function posts(?User $viewer, int $limit): \Illuminate\Support\Collection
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

    private function members(?User $viewer, array $featuredMembers, bool $demo, array $demoEmails): \Illuminate\Support\Collection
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
