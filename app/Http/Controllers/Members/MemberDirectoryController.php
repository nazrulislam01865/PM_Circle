<?php

namespace App\Http\Controllers\Members;

use App\Domain\Billing\Actions\SetTemporaryMembership;
use App\Domain\Billing\Queries\CurrentMemberPlan;
use App\Services\Learning\CourseLessonProgress;
use App\Http\Controllers\Controller;
use App\Support\Admin\PublicPageContent;
use App\Support\Admin\PageVisibility;
use App\Domain\Community\Queries\FeedQuery;
use App\Domain\Identity\Services\MemberProfileOverview;
use App\Domain\Identity\Services\MemberProfileAccess;
use Symfony\Component\HttpFoundation\Response as HttpResponse;
use App\Domain\Identity\Services\ProfileFieldPrivacy;
use App\Models\Profile;
use App\Models\User;
use Illuminate\Http\Request;
use Illuminate\Support\Arr;
use Illuminate\Support\Facades\DB;
use Inertia\Inertia;
use Inertia\Response;

final class MemberDirectoryController extends Controller
{
    public function mentionSuggestions(Request $request): \Illuminate\Http\JsonResponse
    {
        $input = $request->validate(['q' => ['nullable', 'string', 'max:80']]);
        $viewer = $request->user();
        $term = trim($input['q'] ?? '');
        $members = \App\Domain\Community\Services\CommentMentions::followedMembers($viewer)
            ->when($term !== '', fn ($query) => $query->whereRaw('LOWER(name) LIKE ?', ['%'.mb_strtolower(addcslashes($term, '%_\\')).'%']))
            ->select(['id', 'name'])->with('profile:id,user_id,avatar_path,visibility,field_visibility')
            ->orderBy('name')->orderBy('id')->limit(8)->get()
            ->map(fn (User $member): array => [
                'id' => $member->id,
                'name' => $member->name,
                'avatar_path' => ProfileFieldPrivacy::visible($member->profile, 'profile_photo_url', $viewer, $member->id)
                    ? $member->profile->avatar_path : null,
            ]);

        return response()->json(['data' => $members])->header('Cache-Control', 'private, no-store');
    }

    public function index(Request $request): Response
    {
        $filters = $request->validate([
            'search' => ['nullable', 'string', 'max:80'],
            'role' => ['nullable', 'string', 'max:120'],
            'industry' => ['nullable', 'string', 'max:120'],
            'location' => ['nullable', 'string', 'max:250'],
            'tab' => ['nullable', 'in:all,following'],
            'sort' => ['nullable', 'in:recent,name,followers'],
        ]);
        $search = trim($filters['search'] ?? '');
        $role = $filters['role'] ?? '';
        $industry = $filters['industry'] ?? '';
        $location = $filters['location'] ?? '';
        $tab = $filters['tab'] ?? 'all';
        $sort = $filters['sort'] ?? 'recent';
        $viewer = $request->user();
        $viewerId = $viewer && ! $viewer->is_admin ? $viewer->id : null;
        $audiences = ProfileFieldPrivacy::profileAudiences($viewer);

        $query = User::query()
            ->where('users.is_admin', false)
            ->where('users.status', 'active')
            ->whereHas('profile', fn ($profile) => $profile->whereIn('visibility', $audiences)
                ->when($role !== '', function ($profile) use ($role, $viewer): void {
                    ProfileFieldPrivacy::restrictPublicDirectoryField($profile, 'current_job_title', $viewer);
                    $profile->where('role', $role);
                })
                ->when($industry !== '', function ($profile) use ($industry, $viewer): void {
                    ProfileFieldPrivacy::restrictPublicDirectoryField($profile, 'industry', $viewer);
                    $profile->where('industry', $industry);
                })
                ->when($location !== '', function ($profile) use ($location, $viewer): void {
                    ProfileFieldPrivacy::restrictPublicDirectoryField($profile, 'city', $viewer);
                    ProfileFieldPrivacy::restrictPublicDirectoryField($profile, 'country', $viewer);
                    [$city, $country] = array_pad(explode('|', $location, 2), 2, '');
                    if ($city === '') {
                        $profile->where(fn ($query) => $query->whereNull('city')->orWhere('city', ''));
                    } else {
                        $profile->where('city', $city);
                    }
                    if ($country === '') {
                        $profile->where(fn ($query) => $query->whereNull('country')->orWhere('country', ''));
                    } else {
                        $profile->where('country', $country);
                    }
                }))
            ->when(config('pmwaypoint.email_verification_required'), fn ($query) => $query->whereNotNull('users.email_verified_at'))
            ->when($search !== '', fn ($query) => $query->where(function ($query) use ($search, $viewer, $audiences): void {
                $term = '%'.mb_strtolower(addcslashes($search, '%_\\')).'%';
                $query->where(function ($name) use ($term, $viewer, $audiences): void {
                    $name->whereRaw('LOWER(users.name) LIKE ?', [$term])
                        ->whereHas('profile', function ($profile) use ($viewer, $audiences): void {
                            $profile->whereIn('visibility', $audiences);
                            ProfileFieldPrivacy::restrictPublicDirectoryField($profile, 'full_name', $viewer);
                        });
                })->orWhereHas('profile', function ($profile) use ($term, $viewer, $audiences): void {
                    $profile->whereIn('visibility', $audiences)->whereRaw('LOWER(role) LIKE ?', [$term]);
                    ProfileFieldPrivacy::restrictPublicDirectoryField($profile, 'current_job_title', $viewer);
                });
            }))
            ->when($tab === 'following', fn ($query) => $viewerId
                ? $query->whereIn('users.id', DB::table('member_follows')->where('follower_id', $viewerId)->select('followed_id'))
                : $query->whereRaw('1 = 0'))
            ->select(['users.id', 'users.name', 'users.created_at', 'users.account_preferences'])
            ->with(['profile' => fn ($query) => $query->select('id', 'user_id', 'role', 'headline', 'industry', 'city', 'country', 'avatar_path', 'visibility', 'field_visibility')])
            ->withCount(['posts as contributions_count' => fn ($query) => $query
                ->where('status', 'published')->where('visibility', 'public')->where('is_anonymous', false)])
            ->addSelect(['followers_count' => DB::table('member_follows')
                ->selectRaw('COUNT(*)')->whereColumn('followed_id', 'users.id')])
            ->addSelect(['subscribed_plan' => \App\Domain\Billing\Queries\CurrentMemberPlan::activePaidTerms()
                ->select('plans.code')->whereColumn('subscriptions.user_id', 'users.id')
                ->orderByDesc('subscriptions.ends_at')->orderByDesc('subscriptions.id')->limit(1)]);

        if (SetTemporaryMembership::honoursExistingGrants()) {
            $query->addSelect(['temporary_plan' => \App\Domain\Billing\Queries\CurrentMemberPlan::activeComplimentaryGrants()
                ->select('plan_code')->whereColumn('user_id', 'users.id')->limit(1)]);
        }
        if ($viewerId) {
            $query->addSelect(['viewer_follows' => DB::table('member_follows')
                ->selectRaw('1')->whereColumn('followed_id', 'users.id')
                ->where('follower_id', $viewerId)->limit(1)]);
        }

        match ($sort) {
            'name' => $query->orderBy('users.name')->orderBy('users.id'),
            'followers' => $query->orderByDesc('followers_count')->orderByDesc('users.id'),
            default => $query->orderByDesc('users.created_at')->orderByDesc('users.id'),
        };

        $members = $query->paginate(12)->withQueryString();
        $codes = $members->getCollection()->map(fn ($member) => $member->subscribed_plan ?? $member->temporary_plan ?? 'free')->unique()->values();
        $names = DB::table('plans')->whereIn('code', $codes)->pluck('name', 'code');
        $members->through(fn (User $member): array => [
            'id' => $member->id,
            'name' => $member->profile && ProfileFieldPrivacy::visible($member->profile, 'full_name', $viewer, $member->id)
                ? $member->name : 'PMwaypoint member',
            'profile' => [
                'role' => $member->profile && ProfileFieldPrivacy::visible($member->profile, 'current_job_title', $viewer, $member->id) ? $member->profile->role : null,
                'headline' => $member->profile && ProfileFieldPrivacy::visible($member->profile, 'professional_headline', $viewer, $member->id) ? $member->profile->headline : null,
                'industry' => $member->profile && ProfileFieldPrivacy::visible($member->profile, 'industry', $viewer, $member->id) ? $member->profile->industry : null,
                'city' => $member->profile && ProfileFieldPrivacy::visible($member->profile, 'city', $viewer, $member->id) ? $member->profile->city : null,
                'country' => $member->profile && ProfileFieldPrivacy::visible($member->profile, 'country', $viewer, $member->id) ? $member->profile->country : null,
                'avatar_path' => $member->profile && ProfileFieldPrivacy::visible($member->profile, 'profile_photo_url', $viewer, $member->id) ? $member->profile->avatar_path : null,
            ],
            'plan' => $code = $member->subscribed_plan ?? $member->temporary_plan ?? 'free',
            'plan_name' => $names[$code] ?? ucfirst($code),
            'followers_count' => (int) $member->followers_count,
            'contributions_count' => (int) $member->contributions_count,
            'is_following' => (bool) ($member->viewer_follows ?? false),
            'can_follow' => ($member->account_preferences['follow'] ?? 'Members only') !== 'No one',
        ]);

        return Inertia::render('members/Directory', [
            'content' => fn () => PublicPageContent::load('member-directory'),
            'members' => $members,
            'search' => $search,
            'filters' => compact('role', 'industry', 'location', 'tab', 'sort'),
            'filterOptions' => $this->filterOptions($viewer),
        ]);
    }

    /** Bounded, audience-filtered options. Never cache values after visibility changes. */
    private function filterOptions(?User $viewer): array
    {
        $base = Profile::query()->whereIn('visibility', ProfileFieldPrivacy::profileAudiences($viewer))
            ->whereHas('user', fn ($query) => $query->where('is_admin', false)->where('status', 'active')
                ->when(config('pmwaypoint.email_verification_required'), fn ($query) => $query->whereNotNull('email_verified_at')));

        $roleQuery = clone $base;
        ProfileFieldPrivacy::restrictPublicDirectoryField($roleQuery, 'current_job_title', $viewer);
        $roles = $roleQuery->whereNotNull('role')->whereRaw("TRIM(role) <> ''")
            ->distinct()->orderBy('role')->limit(100)->pluck('role')->all();
        $industryQuery = clone $base;
        ProfileFieldPrivacy::restrictPublicDirectoryField($industryQuery, 'industry', $viewer);
        $industries = $industryQuery->whereNotNull('industry')->whereRaw("TRIM(industry) <> ''")
            ->distinct()->orderBy('industry')->limit(100)->pluck('industry')->all();
        $locationQuery = clone $base;
        ProfileFieldPrivacy::restrictPublicDirectoryField($locationQuery, 'city', $viewer);
        ProfileFieldPrivacy::restrictPublicDirectoryField($locationQuery, 'country', $viewer);
        $locations = $locationQuery->where(fn ($query) => $query->whereRaw("TRIM(COALESCE(city, '')) <> ''")->orWhereRaw("TRIM(COALESCE(country, '')) <> ''"))
            ->select(['city', 'country'])->distinct()->orderBy('country')->orderBy('city')->limit(150)->get()
            ->map(fn (Profile $profile) => [
                'value' => ($profile->city ?? '').'|'.($profile->country ?? ''),
                'label' => implode(', ', array_filter([$profile->city, $profile->country])),
            ])->values()->all();

        return ['roles' => $roles, 'industries' => $industries, 'locations' => $locations];
    }

    public function show(Request $request, string $member, FeedQuery $feed, MemberProfileOverview $overview): Response|HttpResponse
    {
        return $this->renderProfile($request, $member, $feed, $overview, false);
    }

    /** Called only from the authenticated, module-protected settings entry. */
    public function owner(Request $request, FeedQuery $feed, MemberProfileOverview $overview): Response|HttpResponse
    {
        abort_unless($request->user(), 403);
        $profileResponse = $this->renderProfile($request, (string) $request->user()->id, $feed, $overview, true);
        $response = $profileResponse instanceof Response ? $profileResponse->toResponse($request) : $profileResponse;
        $response->headers->set('Cache-Control', 'private, no-store');
        $response->headers->set('X-Robots-Tag', 'noindex');
        return $response;
    }

    private function renderProfile(Request $request, string $member, FeedQuery $feed, MemberProfileOverview $overview, bool $ownerRoute): Response|HttpResponse
    {
        // Resolve inside the controller so even a missing account receives the shared Inertia layout.
        $id = filter_var($member, FILTER_VALIDATE_INT, ['options' => ['min_range' => 1]]);
        $member = $id === false ? null : User::query()->find($id);
        $viewer = $request->user()?->is_admin === true ? null : $request->user();
        $member?->load(['profile:id,user_id,role,headline,bio,about,field_visibility,visibility,industry,country,city,skills,avatar_path,cover_photo_path,open_to_opportunities,languages,linkedin_url,editor_details']);
        if (! ($ownerRoute ? MemberProfileAccess::allowsOwnWorkspace($member, $viewer) : MemberProfileAccess::allows($member, $viewer))) {
            abort_if($request->expectsJson(), 404);

            return Inertia::render('members/Unavailable', ['content' => fn () => PublicPageContent::load('member-directory')])->toResponse($request)->setStatusCode(404);
        }
        $isOwnProfile = $viewer?->id === $member->id;
        $profile = $member->profile ?? new Profile(['visibility' => 'private']);
        $filters = $request->validate([
            ($ownerRoute ? 'profile_tab' : 'tab') => ['nullable', 'in:overview,posts,learning,background'], 'cursor' => ['nullable', 'string', 'max:4096'],
            'preview' => ['nullable', 'in:owner,member,guest'], 'network' => ['nullable','in:followers,following'], 'network_page' => ['nullable','integer','min:1','max:100000'],
        ]);
        $preview = $ownerRoute ? 'owner' : ($isOwnProfile ? ($filters['preview'] ?? 'owner') : null);
        $narrowed = $isOwnProfile && $preview !== 'owner';
        $audienceViewer = $preview === 'guest' ? null : $viewer;
        $ownerScope = $isOwnProfile && ! $narrowed;
        if ($narrowed && ! in_array($profile->visibility, ProfileFieldPrivacy::profileAudiences($audienceViewer), true)) {
            return Inertia::render('members/Unavailable', ['content' => fn () => PublicPageContent::load('member-directory'), 'ownerPreviewHref' => route('members.show', $member->id, false)]);
        }
        $project = $overview->forMember($member, $profile, $audienceViewer, true, $narrowed);
        $social = app(\App\Domain\Identity\Services\GrowthProfileCommunity::class);
        $tab = $filters[$ownerRoute ? 'profile_tab' : 'tab'] ?? 'overview';
        $directoryAvailable = ! $ownerRoute || (! PageVisibility::blocked(PageVisibility::rules(), '/members')
            && ! PageVisibility::blocked(PageVisibility::rules(), '/members/'.$member->id));

        if ($viewer && ! $isOwnProfile && $viewer->status === 'active' && ! $viewer->is_admin) {
            // Single indexed write per viewer/day. Guest and self views are never counted.
            DB::table('member_profile_views')->insertOrIgnore([
                'profile_user_id' => $member->id,
                'viewer_id' => $viewer->id,
                'viewed_on' => now()->toDateString(),
                'created_at' => now(),
            ]);
        }

        $audience = $ownerScope ? 'owner' : (in_array('members_only', ProfileFieldPrivacy::profileAudiences($audienceViewer), true) ? 'member' : 'guest');
        $postPage = $feed->page('all', 'All', null, $audienceViewer, $tab === 'posts' ? ($filters['cursor'] ?? null) : null, false, $member->id);
        // Read through the same member/guest visibility scope as the real page, but do not
        // decorate the owner preview with self-only controls, saves, poll votes or identity fields.
        if ($narrowed) {
            foreach ($postPage['data'] as &$item) {
                $item['author'] = ['id'=>$member->id, 'name'=>$project['profile']['name'], 'profile_url'=>route('members.show',$member->id,false),
                    'profile'=>['role'=>$project['profile']['role'] ?: null, 'avatar_path'=>$project['profile']['avatar_path']]];
                foreach (['viewer_is_author','viewer_muted','viewer_saved','viewer_hidden'] as $field) $item[$field] = false;
                foreach (['viewer_reaction','viewer_vote'] as $field) $item[$field] = null;
                unset($item['viewer_follows']);
            }
            unset($item);
        }
        // The current viewer may be the owner of a private profile. Only offer a link a guest can open.
        $publicProfileUrl = $directoryAvailable ? MemberProfileAccess::url($member, null) : null;
        if ($publicProfileUrl !== null && ! PageVisibility::publicPathAvailable('/members/'.$member->id)) {
            $publicProfileUrl = null;
        }
        return Inertia::render('members/Show', [
            'copy' => fn () => array_intersect_key(PublicPageContent::load('member-directory'), array_flip(['profileHeader', 'profileOverview', 'profileBackground', 'profileSidebar', 'profileDialogs'])),
            'member' => ['id' => $member->id, 'name' => $project['profile']['name'], 'profile' => [
                'role' => $project['profile']['role'] ?: null, 'headline' => $project['profile']['headline'] ?: null,
                'bio' => in_array('professional_summary', $project['visibleFields'], true) ? $profile->bio : null]],
            'isOwnProfile' => $isOwnProfile, 'preview' => $preview, 'ownerRoute' => $ownerRoute,
            'publicProfileAvailable' => $publicProfileUrl !== null,
            'publicProfileUrl' => $publicProfileUrl,
            'following' => ! $narrowed && $viewer ? DB::table('member_follows')->where('follower_id', $viewer->id)->where('followed_id', $member->id)->exists() : false,
            'overview' => $project,
            'activeTab' => $tab,
            'canFollow' => ! $isOwnProfile && in_array($profile->visibility, ProfileFieldPrivacy::profileAudiences($viewer), true) && ($member->account_preferences['follow'] ?? 'Members only') !== 'No one',
            'canInteract' => ! $narrowed && in_array('members_only', ProfileFieldPrivacy::profileAudiences($viewer), true),
            'posts' => $postPage,
            'network' => $directoryAvailable && in_array('connections', $project['visibleFields'], true) ? $social->network($member, $audienceViewer, $ownerScope, $filters['network'] ?? null, (int) ($filters['network_page'] ?? 1)) : null,
            'milestones' => in_array('earned_milestones', $project['visibleFields'], true) ? $social::awards($member, $audience) : [],
            'learningCourses' => fn () => in_array($tab, ['overview', 'learning'], true) && in_array('learning_journey', $project['visibleFields'], true)
                ? $this->learningCourses($member, $ownerScope) : [],
            'suggestions' => $directoryAvailable ? $social->suggestions($member, $audienceViewer) : [],
        ]);
    }

    /** Lesson progress stays with the owner. Other viewers see only which courses were taken and finished. */
    private function learningCourses(User $member, bool $ownerScope): array
    {
        $courses = app(CourseLessonProgress::class)->enrolledCourses($member, app(CurrentMemberPlan::class)->code($member));

        return array_map(static fn (array $course): array => [
            ...Arr::only($course, ['slug', 'title', 'category', 'level', 'coverUrl']),
            'finished' => $course['total'] > 0 && $course['completed'] === $course['total'],
            ...($ownerScope ? ['progress' => Arr::only($course, ['percent', 'completed', 'total', 'next', 'eligible'])] : []),
        ], $courses);
    }

    public function follow(Request $request, User $member)
    {
        abort_if($request->user()->id === $member->id, 422, 'You cannot follow yourself.');
        $inserted = DB::transaction(function () use ($request, $member) {
            $target = User::query()->whereKey($member->id)->lockForUpdate()->firstOrFail();
            abort_unless($target->is_admin !== true && $target->status === 'active' && $target->hasVerifiedEmail()
                && $target->profile()->whereIn('visibility', ProfileFieldPrivacy::profileAudiences($request->user()))->exists(), 404);
            abort_if(($target->account_preferences['follow'] ?? 'Members only') === 'No one', 403, 'This member is not accepting new followers.');
            return DB::table('member_follows')->insertOrIgnore([
                'follower_id' => $request->user()->id, 'followed_id' => $target->id,
                'created_at' => now(), 'updated_at' => now(),
            ]);
        }, 3);
        if ($inserted) {
            app(\App\Domain\Notifications\ActivityNotifier::class)->forFollow($request->user(), $member);
        }
        return $request->expectsJson() ? response()->json(['following' => true]) : back();
    }

    public function unfollow(Request $request, User $member)
    {
        DB::table('member_follows')->where('follower_id', $request->user()->id)->where('followed_id', $member->id)->delete();
        return $request->expectsJson() ? response()->json(['following' => false]) : back();
    }
}
