<?php

namespace App\Http\Controllers\Community;

use App\Domain\Identity\Services\MemberProfileAccess;
use App\Http\Controllers\Controller;
use App\Domain\Community\Actions\PublishPost;
use App\Domain\Community\Services\EngagementStats;
use App\Domain\Community\Queries\PostReactionSummary;
use App\Domain\Community\Queries\RelevantCommentPage;
use App\Domain\Community\Queries\FeedTabAvailability;
use App\Domain\Community\Queries\PostCheckFeed;
use App\Http\Requests\Community\StorePostRequest;
use App\Models\Post;
use App\Models\Scenario;
use App\Domain\Community\Services\PostCheckPolicy;
use App\Domain\Community\Media\CommunityImageVariants;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Storage;
use Symfony\Component\HttpFoundation\BinaryFileResponse;
use Inertia\Inertia;
use Inertia\Response;
use Illuminate\Support\Facades\DB;
use App\Support\Admin\PageVisibility;
use App\Support\Admin\PublicPageContent;

class PostController extends Controller
{
    public function index(Request $request, \App\Domain\Community\Queries\FeedQuery $feed): Response
    {
        $validated = $request->validate([
            'topic' => ['nullable', \Illuminate\Validation\Rule::in(['All', ...\App\Domain\Community\Queries\GrowthConversations::LEGACY, ...\App\Domain\Community\Queries\GrowthConversations::FORMATS])],
            'tag' => ['nullable', 'string', 'max:80'],
            'sort' => ['nullable', 'in:newest,liked'],
            // "for-you" is accepted for old links and opens Latest.
            'view' => ['nullable', 'in:latest,for-you,top,unanswered'],
            'search' => ['nullable', 'string', 'max:80'],
            'page' => ['nullable', 'integer', 'min:1', 'max:100000'],
            'tab' => ['nullable', 'in:all,following,mine,saved,hidden,private,restricted'],
            'private_before' => ['nullable', 'integer', 'min:1'],
        ]);
        $topic = $validated['topic'] ?? 'All';
        $tab = ($validated['tab'] ?? 'all') === 'restricted' ? 'private' : ($validated['tab'] ?? 'all');
        $search = $validated['search'] ?? null;

        $viewer = $request->user();
        $canCompose = $viewer && $viewer->status === 'active' && ! $viewer->is_admin
            && $viewer->onboarding_step >= 3 && $viewer->hasVerifiedEmail();

        // Restricted posts are an owner-only moderation list, never a published feed.
        abort_if($tab === 'private' && ! $canCompose, 403);

        return Inertia::render('community/Feed', [
            'content' => fn () => PublicPageContent::load('community-public'),
            'growthClapEnabled' => fn () => in_array('clap', \App\Support\Community\ReactionIconCatalog::activeTypes(true), true),
            'drafts' => fn () => $canCompose ? Post::draftsFor($viewer->id) : [],
            'postChecks' => fn () => $canCompose ? app(PostCheckFeed::class)->forMember($viewer->id, $tab === 'private' && isset($validated['private_before']) ? (int) $validated['private_before'] : null) : null,
            'flashStatus' => fn () => $canCompose ? $request->session()->get('status') : null,
            'posts' => $tab === 'private'
                ? ['data' => [], 'next_cursor' => null, 'previous_cursor' => null, 'has_more' => false]
                : $feed->page($tab, $topic, $search, $request->user(), growthTag: $validated['tag'] ?? '', growthSort: $validated['sort'] ?? 'newest', growthView: $validated['view'] ?? '', pageNumber: (int) ($validated['page'] ?? 1)),
            'growthFilters' => ['tag' => $validated['tag'] ?? '', 'sort' => $validated['sort'] ?? 'newest', 'view' => $validated['view'] ?? ''],
            'growthTopics' => fn () => \App\Domain\Community\Queries\GrowthConversations::topics(),
            'topicCounts' => fn () => \App\Domain\Community\Queries\GrowthConversations::topicCounts($canCompose ? $viewer->id : null),
            'focusPost' => fn () => \App\Domain\Community\Queries\GrowthConversations::postInFocus($canCompose ? $viewer->id : null),
            'growthFormats' => \App\Domain\Community\Queries\GrowthConversations::FORMATS,
            'newMembers' => fn () => \App\Domain\Community\Queries\NewestMembers::for($request->user()),
            'activeTopic' => $topic,
            'feedTab' => $tab,
            'feedScopeCounts' => app(FeedTabAvailability::class)->forViewer($request->user()),
            'search' => $search,
            'virtualFeedEnabled' => (bool) config('pmwaypoint.virtual_feed_enabled', true),
        ]);
    }

    private function todayScenario(): ?Scenario
    {
        if (PageVisibility::blocked(PageVisibility::rules(), '/daily-challenge', [])) return null;
        return Scenario::query()->where('status', 'published')->whereNotNull('published_at')->where('published_at','<=', now())
            ->where(fn ($q) => $q->whereNull('expires_at')->orWhere('expires_at', '>', now()))
            ->where(fn ($q) => $q->where('daily_slot', now('Asia/Dhaka')->toDateString())->orWhere(fn ($manual) => $manual->whereNull('daily_slot')->whereDate('published_at', now()->toDateString())))
            ->latest('published_at')->first(['id', 'slug', 'title', 'summary']);
    }

    private function latestStory(): ?object
    {
        if (! config('newsletter.enabled') || PageVisibility::blocked(PageVisibility::rules(), '/newsroom', [])) return null;
        return DB::table('newsletter_issues')->where('status', 'published')->whereNotNull('published_at')->where('published_at', '<=', now())
            ->orderByDesc('published_at')->orderByDesc('id')->first(['slug', 'title']);
    }

    /** 12-item JSON cursor pages; no Inertia shell or extra scenario query. */
    public function feedPage(Request $request, \App\Domain\Community\Queries\FeedQuery $feed): \Illuminate\Http\JsonResponse
    {
        $validated = $request->validate([
            'tab' => ['nullable', 'in:all,following,mine,saved,hidden'],
            'topic' => ['nullable', \Illuminate\Validation\Rule::in(['All', ...\App\Domain\Community\Queries\GrowthConversations::LEGACY, ...\App\Domain\Community\Queries\GrowthConversations::FORMATS])],
            'tag' => ['nullable', 'string', 'max:80'],
            'sort' => ['nullable', 'in:newest,liked'],
            // "for-you" is accepted for old links and opens Latest.
            'view' => ['nullable', 'in:latest,for-you,top,unanswered'],
            'search' => ['nullable', 'string', 'max:80'],
            'cursor' => ['required', 'string', 'max:4096'],
            'context' => ['nullable', 'in:community,dashboard'],
        ]);
        $dashboard = ($validated['context'] ?? 'community') === 'dashboard';
        if ($dashboard) {
            abort_unless($request->user(), 401);
            abort_unless($request->user()->onboarding_step >= 3 && $request->user()->status === 'active'
                && ! $request->user()->is_admin && $request->user()->hasVerifiedEmail(), 403);
        }

        $page = $feed->page($validated['tab'] ?? 'all', $validated['topic'] ?? 'All',
            $validated['search'] ?? null, $request->user(), $validated['cursor'], $dashboard, growthTag: $validated['tag'] ?? '', growthSort: $validated['sort'] ?? 'newest', growthView: $dashboard ? '' : ($validated['view'] ?? ''));
        if ($dashboard) {
            $page['data'] = $feed->dashboardPosts($page['data']);
        }

        return response()->json($page)->header('Cache-Control', 'private, no-store');
    }

    public function show(Post $post, Request $request): Response
    {
        abort_unless($post->status === 'published' && ($post->visibility === 'public' || ($post->visibility === 'members' && $request->user()?->onboarding_step >= 3
            && $request->user()?->status === 'active' && ! $request->user()?->is_admin
            && $request->user()?->hasVerifiedEmail())
            || ($post->visibility === Post::ONLY_ME && $request->user()?->id === $post->author_id)), 404);
        if ($request->user()) abort_unless(Post::query()->whereKey($post->id)->notHiddenBy($request->user()->id)->exists(), 404);
        $post->load([
            'author:id,name,status,is_admin,email_verified_at',
            'author.profile:id,user_id,role,avatar_path,visibility,field_visibility'
        ]);
        if (EngagementStats::readsEnabled()) {
            $stats = \Illuminate\Support\Facades\DB::table('post_engagement_stats')
                ->where('post_id', $post->id)->first();
            foreach (['comments', 'reactions', 'likes', 'loves'] as $label) {
                $column = match ($label) {
                    'comments' => 'comments_count', 'reactions' => 'reactions_count',
                    'likes' => 'like_count', 'loves' => 'love_count',
                };
                $post->setAttribute($label.'_count', $stats ? (int) $stats->{$column} : null);
            }
        } else {
            $post->loadCount([
                'comments' => fn ($query) => $query->visible(), 'reactions',
                'reactions as likes_count' => fn ($query) => $query->where('type', 'like'),
                'reactions as loves_count' => fn ($query) => $query->where('type', 'love'),
            ]);
        }

        // One per-post read for the detail page; the feed uses a batched projection.
        if (EngagementStats::readsEnabled()) {
            $post->setAttribute('engagement_version', $stats->version ?? null);
            foreach (EngagementStats::TYPES as $type) {
                $post->setAttribute($type.'_count', $stats ? (int) $stats->{$type.'_count'} : null);
            }
        }
        PostReactionSummary::attach(collect([$post]), growth: true);

        $commentQuery = $post->comments()
            ->threadRoots()->notReportedBy($request->user()?->id)
            ->with(['author:id,name,status,is_admin,email_verified_at', 'author.profile:id,user_id,role,avatar_path,visibility,field_visibility'])
            ->withEngagement(true)
            ->with(['replies' => fn ($query) => $query->visible()->notReportedBy($request->user()?->id)->orderBy('created_at')->orderBy('id')->limit(2)
                ->with(['author:id,name,status,is_admin,email_verified_at', 'author.profile:id,user_id,role,avatar_path,visibility,field_visibility'])->withEngagement()])
            ;
        $commentSort = in_array($request->query('sort'), ['newest', 'oldest'], true) ? $request->query('sort') : 'relevant';
        if ($commentSort !== 'relevant') {
            $direction = $commentSort === 'oldest' ? 'asc' : 'desc';
            $page = $commentQuery->orderBy('created_at', $direction)->orderBy('id', $direction)->cursorPaginate(12)->appends(['sort' => $commentSort]);
            $commentRows = $page->getCollection();
            $nextCommentPage = $page->nextPageUrl();
            $refreshRelevant = false;
        } else {
            $ranked = RelevantCommentPage::page($post, $request, $commentQuery->getQuery());
            $commentRows = $ranked['rows'];
            $nextCommentPage = $ranked['next'];
            $refreshRelevant = $ranked['refresh'];
        }


        if ($post->topic === 'Poll') $post->load(['pollOptions' => fn ($query) => $query->withCount('votes')]);
        $post->setAttribute('viewer_vote', $request->user() && $post->topic === 'Poll'
            ? (int) (\Illuminate\Support\Facades\DB::table('post_poll_votes')->where('post_id', $post->id)
                ->where('user_id', $request->user()->id)->value('option_id') ?? 0) : null);
        $post->setAttribute('viewer_is_author', (bool) ($request->user() && $post->author_id === $request->user()->id));
        $post->setAttribute('viewer_muted', (bool) ($post->viewer_is_author && $post->notifications_muted_at));
        MemberProfileAccess::decorateAuthor($post->author, $request->user());
        if ($request->user() && ! $post->is_anonymous) {
            $post->setAttribute('viewer_follows', DB::table('member_follows')->where('follower_id', $request->user()->id)->where('followed_id', $post->author_id)->exists());
        }
        $post->anonymizeForPublic();

        foreach ($commentRows as $comment) {
            $comment->redactDeletedThread();
            $comment->setAttribute('viewer_is_author', ! $comment->trashed() && $request->user()?->id === $comment->author_id);
            if (! $comment->trashed()) MemberProfileAccess::decorateAuthor($comment->author, $request->user());
            $comment->anonymizeForPublic();
            foreach ($comment->replies as $reply) {
                $reply->setAttribute('viewer_is_author', $request->user()?->id === $reply->author_id);
                MemberProfileAccess::decorateAuthor($reply->author, $request->user());
                $reply->anonymizeForPublic();
            }
        }

        $visibleCommentIds = $commentRows->flatMap(fn ($root) =>
            $root->replies->pluck('id')->push($root->id))->all();
        $counts=\App\Domain\Community\Queries\GrowthConversations::reactionCounts($visibleCommentIds);
        foreach ($commentRows as $root) {
            if (! $root->trashed()) $root->setAttribute('growth_counts', $counts[$root->id]??[]);
            foreach ($root->replies as $child) $child->setAttribute('growth_counts', $counts[$child->id]??[]);
        }
        $viewerCommentReactions = $request->user() && $visibleCommentIds
            ? \Illuminate\Support\Facades\DB::table('comment_likes')
                ->where('user_id', $request->user()->id)
                ->whereIn('comment_id', $visibleCommentIds)->pluck('type', 'comment_id')
            : collect();

        return Inertia::render('community/PostShow', [
            'content' => fn () => PublicPageContent::load('community-public'),
            'growthClapEnabled' => fn () => in_array('clap', \App\Support\Community\ReactionIconCatalog::activeTypes(true), true),
            'post' => $post,
            'todayScenario' => fn () => $this->todayScenario(),
            'growthNews' => fn () => $this->latestStory(),
            'comments' => ['data' => $commentRows, 'next_page_url' => $nextCommentPage, 'refresh_relevant' => $refreshRelevant],
            'commentSort' => $commentSort,
            'viewerReaction' => $request->user() ? $post->reactions()->where('user_id', $request->user()->id)->value('type') : null,
            'viewerSaved' => $request->user() ? $post->saves()->where('user_id', $request->user()->id)->exists() : false,
            'viewerLikedCommentIds' => $viewerCommentReactions->filter(fn ($type) => $type === 'like')->keys()->values(),
            'viewerCommentReactions' => $viewerCommentReactions,
            'showDemoContent' => app()->environment(['local', 'testing']) && config('pmwaypoint.demo_content_enabled'),
            'relatedPosts' => Post::query()->notReportedBy($request->user()?->id)
                ->where('status', 'published')
                ->where('visibility', 'public')
                ->where('id', '!=', $post->id)
                ->when($request->user(), fn ($query) => $query->whereNotExists(fn ($hidden) => $hidden->selectRaw('1')
                    ->from('post_hides')->whereColumn('post_hides.post_id', 'posts.id')
                    ->where('post_hides.user_id', $request->user()->id)))
                ->when(app()->environment(['local', 'testing']) && config('pmwaypoint.demo_content_enabled'), fn ($q) => $q->whereNotNull('title'))
                ->when(EngagementStats::readsEnabled(), fn ($query) => $query
                    ->leftJoin('post_engagement_stats as related_stats', 'related_stats.post_id', '=', 'posts.id')
                    ->select('posts.id', 'posts.title', 'posts.body')
                    ->selectRaw("COALESCE(related_stats.comments_count, (SELECT COUNT(*) FROM comments c WHERE c.post_id = posts.id AND c.deleted_at IS NULL AND (c.check_status IS NULL OR c.check_status = 'approved') AND (c.parent_id IS NULL OR EXISTS (SELECT 1 FROM comments r WHERE r.id = c.parent_id AND r.post_id = c.post_id AND r.parent_id IS NULL AND (r.deleted_at IS NULL OR r.thread_retained = true) AND (r.check_status IS NULL OR r.check_status = 'approved'))))) AS comments_count"))
                ->when(! EngagementStats::readsEnabled(), fn ($query) => $query->withCount(['comments' => fn ($query) => $query->visible()]))
                ->latest('posts.published_at')
                ->limit(3)
                ->get(['posts.id', 'posts.title', 'posts.body']),
        ]);
    }

    /** Only the submitting member can preview unapproved attachments. */
    public function checkMedia(Request $request, Post $post, string $filename): BinaryFileResponse
    {
        abort_unless($request->user() && $request->user()->id === $post->author_id
            && in_array($post->status, ['draft', 'pending_check', 'restricted', 'check_error', 'pending_review', 'rejected'], true)
            && preg_match('/\A[A-Za-z0-9_-]+\.(?:jpg|jpeg|png|webp)\z/iD', $filename)
            && $post->getRawOriginal('image_path') === '/posts/'.$post->id.'/check-media/'.$filename, 404);
        $disk = Storage::disk('local');
        $path = 'post-check-images/'.$filename;
        abort_unless($disk->exists($path), 404);
        return response()->file($disk->path($path), [
            'Content-Type' => match (strtolower(pathinfo($filename, PATHINFO_EXTENSION))) {
                'png' => 'image/png', 'webp' => 'image/webp', default => 'image/jpeg',
            },
            'Cache-Control' => 'private, no-store', 'X-Content-Type-Options' => 'nosniff',
        ]);
    }

    /** Public post media is served without requiring a storage symlink. */
    /** Serve members-only images only after checking post visibility and exact stored filename. */
    public function privateMedia(Request $request, Post $post, string $filename): BinaryFileResponse
    {
        abort_unless($request->user()?->onboarding_step >= 3 && $request->user()?->status === 'active'
            && ! $request->user()?->is_admin && $request->user()?->hasVerifiedEmail()
            && $post->status === 'published'
            && ($post->visibility === 'members' || ($post->visibility === Post::ONLY_ME && $request->user()->id === $post->author_id))
            && $post->image_path === '/posts/'.$post->id.'/media/'.$filename
            && preg_match('/\A[A-Za-z0-9_-]+\.(?:jpg|jpeg|png|webp)\z/iD', $filename), 404);
        if ($request->user()) abort_unless(Post::query()->whereKey($post->id)->notReportedBy($request->user()->id)->exists(), 404);
        return app(CommunityImageVariants::class)->response(
            'local', 'post-images-private/'.$filename, $request->integer('size'), false,
        );
    }

    public function media(Request $request, string $filename): BinaryFileResponse
    {
        abort_unless(preg_match('/\A[a-zA-Z0-9_-]+\.(?:jpg|jpeg|png|webp)\z/iD', $filename), 404);
        // All community post images use this endpoint, including legacy stored URLs.
        abort_unless(Post::query()->notReportedBy($request->user()?->id)->where('status', 'published')->where('visibility', 'public')
            ->whereIn('image_path', ['/post-media/'.$filename, '/storage/post-images/'.$filename,
                'storage/post-images/'.$filename, '/post-images/'.$filename, 'post-images/'.$filename])->exists(), 404);
        // A previously published attachment may be reported later; do not cache it publicly.
        return app(CommunityImageVariants::class)->response(
            'public', 'post-images/'.$filename, $request->integer('size'), false,
        );
    }

    public function store(StorePostRequest $request, PublishPost $action): RedirectResponse
    {
        app(PostCheckPolicy::class)->assertCanContribute($request->user()->id);
        $post = $action->execute($request->user(), $request->validated());
        $post->refresh();
        $message = match ($post->status) {
            'draft' => 'Draft saved. Only you can see it.',
            'restricted' => 'Your post is restricted. Review it from Private posts.',
            'pending_review' => 'Your post is awaiting administrator review.',
            default => 'Your post has been published.',
        };
        return to_route($request->validated('return_to') === 'community' ? 'community.index' : 'dashboard')->with('status', $message);
    }
}
