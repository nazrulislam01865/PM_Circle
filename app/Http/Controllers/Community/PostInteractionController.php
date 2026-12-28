<?php

namespace App\Http\Controllers\Community;

use App\Http\Controllers\Controller;
use App\Http\Requests\Community\ReportContentRequest;
use App\Domain\Identity\Services\MemberProfileAccess;
use App\Domain\Identity\Services\ProfileFieldPrivacy;
use App\Domain\Community\Actions\ReactToPost;
use App\Domain\Community\Actions\ReactToComment;
use App\Domain\Community\Services\EngagementStats;
use App\Domain\Community\Queries\PostReactionSummary;
use App\Support\Community\ReactionIconCatalog;
use App\Domain\Community\Services\PostCheckPolicy;
use App\Domain\Community\Media\CommunityImageVariants;
use App\Support\ProfileMediaUrl;
use Illuminate\Support\Facades\DB;
use Illuminate\Http\Exceptions\HttpResponseException;
use App\Models\Comment;
use App\Models\Post;
use App\Models\User;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;
use Illuminate\Support\Facades\Storage;
use Symfony\Component\HttpFoundation\BinaryFileResponse;

class PostInteractionController extends Controller
{
    private function ensurePublic(Post $post, ?Request $request = null): void
    {
        abort_unless($post->readableBy($request?->user()), 404);
        if ($request?->user()) abort_unless(Post::query()->whereKey($post->id)->notHiddenBy($request->user()->id)->exists(), 404);
    }

    private function ensureWritesOpen(): void
    {
        if (config('community.engagement_write_gate', false)) {
            throw new HttpResponseException(response()->json([
                'message' => 'Community interactions are briefly unavailable for maintenance. Please retry.',
            ], 503)->header('Retry-After', '60'));
        }
    }

    /** Load only the visible comment preview when a member expands the card. */
    public function previewComments(Request $request, Post $post): JsonResponse
    {
        $this->ensurePublic($post, $request);
        $sort = $request->query('sort') === 'newest' ? 'newest' : 'relevant';
        $query = $post->comments()->threadRoots()->notReportedBy($request->user()?->id)
            ->with(['author:id,name,status,is_admin,email_verified_at', 'author.profile:id,user_id,avatar_path,visibility,field_visibility'])
            ->withEngagement(true)
            ->with(['replies' => fn ($replies) => $replies->visible()->notReportedBy($request->user()?->id)->orderBy('created_at')->orderBy('id')->limit(2)
                ->with(['author:id,name,status,is_admin,email_verified_at', 'author.profile:id,user_id,avatar_path,visibility,field_visibility'])->withEngagement()]);
        if ($sort === 'relevant') {
            $query->orderByDesc('comments.is_highlighted')->orderByDesc('likes_count');
        }
        $rows = ($sort === 'newest' ? $query->orderByDesc('created_at') : $query)->orderByDesc('id')->limit(6)->get();
        $hasMore = $rows->count() > 5;
        $rows = $rows->take(5);
        $visibleIds = $rows->flatMap(fn (Comment $comment) =>
            $comment->replies->pluck('id')->push($comment->id));
        $likedIds = $request->user() && $visibleIds->isNotEmpty()
            ? DB::table('comment_likes')->where('user_id', $request->user()->id)
                ->whereIn('comment_id', $visibleIds)->pluck('type', 'comment_id')->all()
            : [];
        $liked = $likedIds;
        $viewer = $request->user();
        $serialize = function (Comment $comment) use (&$serialize, $liked, $viewer): array {
            if ($comment->trashed()) return [
                'id' => $comment->id, 'body' => 'Comment deleted', 'deleted_at' => $comment->deleted_at?->toIso8601String(),
                'viewer_is_author' => false, 'media_url' => null, 'created_at' => $comment->created_at?->toIso8601String(),
                'likes_count' => 0, 'viewer_liked' => false, 'viewer_reaction' => null,
                'replies_count' => (int) ($comment->replies_count ?? 0), 'author' => ['name' => 'Comment deleted'],
                'replies' => $comment->replies->map($serialize)->values()->all(),
            ];
            return [
                'id' => $comment->id,
                'viewer_is_author' => $viewer?->id === $comment->author_id,
                'body' => $comment->body, 'mentions' => $comment->mentions,
                'media_url' => $comment->media_url,
                'created_at' => $comment->created_at?->toIso8601String(),
                'likes_count' => (int) $comment->likes_count,
                'version' => $comment->engagement_version === null ? null : (int) $comment->engagement_version,
                'replies_count' => (int) ($comment->replies_count ?? 0),
                'viewer_liked' => ($liked[$comment->id] ?? null) === 'like',
                'viewer_reaction' => $liked[$comment->id] ?? null,
                'author' => $comment->is_anonymous ? ['name' => 'Anonymous member'] : [
                    'id' => $comment->author_id,
                    'name' => $comment->author?->name ?? 'Member',
                    'profile_url' => MemberProfileAccess::url($comment->author, $viewer),
                    'avatar_path' => $this->commentAvatar($comment->author, $viewer),
                ],
                'replies' => $comment->relationLoaded('replies')
                    ? $comment->replies->map($serialize)->values()->all() : [],
            ];
        };

        return response()->json(['data' => $rows->map($serialize)->values(), 'has_more' => $hasMore]);
    }

    /** Media is private on disk: the download route checks the parent post's visibility. */
    public function commentMedia(Request $request, Post $post, Comment $comment, string $filename): BinaryFileResponse
    {
        $this->ensurePublic($post, $request);
        abort_unless($comment->post_id === $post->id && ! $comment->trashed()
            && $comment->isVisible() && Comment::query()->whereKey($comment->id)->notReportedBy($request->user()?->id)->exists()
            && preg_match('/\A[a-zA-Z0-9_-]+\.(?:jpg|jpeg|png|webp|gif)\z/iD', $filename)
            && $comment->media_path === 'comment-media/'.$filename, 404);
        return app(CommunityImageVariants::class)->response(
            'local', $comment->media_path, $request->integer('size'), false,
        );
    }

    public function comment(Request $request, Post $post): RedirectResponse|JsonResponse
    {
        $this->ensurePublic($post, $request);
        $this->ensureWritesOpen();
        $data = $request->validate([
            'body' => ['nullable', 'required_without:media', 'string', 'min:2', 'max:2000'],
            'media' => ['nullable', 'file', 'image', 'mimes:jpg,jpeg,png,webp,gif', 'extensions:jpg,jpeg,png,webp,gif', new \App\Rules\SafeMemberUploadName, 'max:5120'],
            'parent_id' => ['nullable', 'integer', 'min:1'],
            'submission_key' => ['nullable', 'uuid'],
            'is_anonymous' => ['sometimes', 'boolean', Rule::prohibitedIf(function () use ($request) {
                if (! $request->boolean('is_anonymous')) return false;
                $plan = app(\App\Domain\Billing\Queries\CurrentMemberPlan::class)->code($request->user());
                return ! \App\Domain\Billing\Queries\ModuleAccess::enabled($plan, 'anonymous', in_array($plan, ['plus', 'pro'], true));
            })],
            ...\App\Domain\Community\Services\CommentMentions::rules(),
        ]);
        $key = isset($data['submission_key']) ? strtolower($data['submission_key']) : null;
        $body = trim($data['body'] ?? '');
        $parentId = isset($data['parent_id']) ? (int) $data['parent_id'] : null;
        $intent = [$post->id, $parentId, $body, isset($data['media']) ? hash_file('sha256', $data['media']->getRealPath()) : null];
        if (! empty($data['is_anonymous'])) $intent[] = 'anonymous';
        if (! empty($data['mentions'])) $intent[] = [array_map(fn ($item) => ['id' => (int) $item['id'], 'start' => (int) $item['start']], $data['mentions']), (int) ($data['reply_to_id'] ?? 0)];
        $hash = $key ? hash('sha256', json_encode($intent, JSON_THROW_ON_ERROR)) : null;
        $path = null;
        $replayed = false;
        try {
            $comment = DB::transaction(function () use ($post, $request, $data, $key, $hash, $body, $parentId, &$path, &$replayed): Comment {
                $user = $request->user();
                EngagementStats::lockMember($user->id);
                $lockedPost = EngagementStats::lockAccessiblePost($post->id, $user);
                if ($key) {
                    $original = Comment::withTrashed()->where('author_id', $user->id)->where('submission_key', $key)->first();
                    if ($original) {
                        abort_unless(hash_equals((string) $original->request_hash, $hash), 409, 'This submission key was already used with different content.');
                        abort_if($original->trashed(), 410, 'This comment was deleted.');
                        $replayed = true;
                        return $original;
                    }
                }
                abort_if($lockedPost->comments_closed, 423, 'Comments are closed.');
                $policy = app(PostCheckPolicy::class);
                $policy->assertCanContribute($user->id);
                if ($parentId !== null) {
                    abort_unless(Comment::query()->whereKey($parentId)->where('post_id', $post->id)
                        ->threadRoots()->notReportedBy($user->id)->exists(), 422, 'The comment is unavailable for replies.');
                }
                $mentions = [];
                if (! empty($data['mentions'])) {
                    $replyAuthor = null;
                    if ($parentId !== null) {
                        $targetId = (int) ($data['reply_to_id'] ?? $parentId);
                        $replyAuthor = Comment::query()->visible()->notReportedBy($user->id)->where('post_id', $post->id)
                            ->where('is_anonymous', false)->whereKey($targetId)->where(fn ($query) => $query->whereKey($parentId)->orWhere('parent_id', $parentId))->value('author_id');
                    }
                    $mentions = \App\Domain\Community\Services\CommentMentions::resolve($user, $body, $data['mentions'], $replyAuthor === null ? null : (int) $replyAuthor);
                }
                // Store only after replay detection. Reuse staged media if a deadlock retries the transaction.
                if ($path === null && isset($data['media'])) {
                    $path = $data['media']->store('comment-media', 'local');
                    if (! $path) throw new \RuntimeException('Unable to store comment attachment.');
                }
                $comment = $post->comments()->create([
                    'body' => $body, 'mentions' => $mentions ?: null, 'parent_id' => $parentId, 'author_id' => $user->id,
                    'media_path' => $path, 'submission_key' => $key, 'request_hash' => $hash,
                    'check_status' => null, 'is_anonymous' => (bool)($data['is_anonymous'] ?? false),
                ]);
                DB::afterCommit(static fn () => app(\App\Domain\Notifications\ActivityNotifier::class)->forComment($comment, $user->name));
                return $comment;
            }, 3);
        } catch (\Throwable $exception) {
            // An after-commit callback can fail after the record was saved. Never delete committed media.
            if ($path && ! Comment::withTrashed()->where('media_path', $path)->exists()) Storage::disk('local')->delete($path);
            throw $exception;
        }
        if (! $replayed && $path) app(CommunityImageVariants::class)->queue('local', $path);
        if ($request->expectsJson()) {
            $comment->refresh();
            $status = $comment->check_status;
            if (EngagementStats::locallyVisible($comment) && ! $comment->isVisible()) $status = 'restricted';
            return response()->json(['comment' => $this->commentResult($comment, $request),
                'check_status' => $status, 'replayed' => $replayed], $replayed ? 200 : 201);
        }
        return back();
    }

    /** Owner-only polling; never return pending media or another member's comment. */
    public function commentCheckStatus(Request $request, Post $post, Comment $comment): JsonResponse
    {
        $this->ensurePublic($post, $request);
        abort_unless($comment->post_id === $post->id
            && $comment->author_id === $request->user()?->id && ! $comment->trashed(), 404);
        return response()->json([
            'status' => EngagementStats::locallyVisible($comment) && ! $comment->isVisible() ? 'restricted' : ($comment->check_status ?? 'approved'),
            'reason' => in_array($comment->check_status, ['restricted', 'check_error', 'pending_review'], true)
                ? $comment->check_reason : null,
            'comment' => $comment->isVisible() ? $this->commentResult($comment, $request) : null,
        ])->header('Cache-Control', 'private, no-store');
    }

    public function reportComment(ReportContentRequest $request, Post $post, Comment $comment): JsonResponse
    {
        abort_unless($comment->post_id === $post->id, 404);
        abort_if($comment->author_id === $request->user()->id, 403);
        $data = $request->validated();
        $result = DB::transaction(function () use ($request, $post, $comment, $data): array {
            // Serialize report submission against moderation; do not alter global engagement.
            EngagementStats::lockMember($comment->author_id);
            EngagementStats::lockAccessiblePost($post->id, $request->user());
            $locked = EngagementStats::lockComment($comment);
            abort_unless(! $locked->trashed() && $locked->isVisible(), 404);
            $inserted = DB::table('post_reports')->insertOrIgnore([
                'post_id' => $post->id, 'comment_id' => $locked->id, 'reporter_id' => $request->user()->id,
                'reason' => $data['reason'], 'details' => $data['details'] ?? null, 'status' => 'pending',
                'created_at' => now(), 'updated_at' => now(),
            ]);
            if (! $inserted) {
                abort_unless(DB::table('post_reports')->where('comment_id', $locked->id)
                    ->where('reporter_id', $request->user()->id)->where('status', 'pending')->exists(),
                    409, 'You have already reported this comment and a decision was recorded.');
            } else {
                app(\App\Domain\Notifications\ActivityNotifier::class)->forNewReport($post->id, $locked->id, $request->user()->id);
            }
            $count = EngagementStats::readsEnabled() ? DB::table('post_engagement_stats')->where('post_id', $post->id)->value('comments_count') : null;
            $rootId = $locked->parent_id ?? $locked->id;
            $replies = EngagementStats::commentReadsEnabled() ? DB::table('comment_engagement_stats')->where('comment_id', $rootId)->value('replies_count') : null;
            return ['reported' => true, 'hidden' => true,
                'post_comments_count' => (int) ($count ?? Comment::query()->where('post_id', $post->id)->visible()->count()),
                'root_replies_count' => (int) ($replies ?? Comment::query()->where('post_id', $post->id)->where('parent_id', $rootId)->visible()->count()),
                'thread_retained' => false];
        }, 3);
        return response()->json($result, 201);
    }

    public function destroyComment(Request $request, Post $post, Comment $comment): JsonResponse
    {
        $this->ensureWritesOpen();
        return DB::transaction(function () use ($request, $post, $comment): JsonResponse {
            EngagementStats::lockMember((int) $comment->author_id);
            $locked = EngagementStats::lockPost((int) $post->id);
            if ($locked->visibility === 'private') abort_unless($locked->readableBy($request->user()), 404);
            abort_unless($comment->post_id === $post->id && $comment->author_id === $request->user()->id, 403);
            app(\App\Domain\Activity\Services\ActivityAudit::class)->deleteContent($comment, (int) $request->user()->id, retainReplies: true);
            $count = EngagementStats::readsEnabled() ? DB::table('post_engagement_stats')->where('post_id', $post->id)->value('comments_count') : null;
            $count ??= Comment::query()->where('post_id', $post->id)->visible()->count();
            $rootId = $comment->parent_id ?? $comment->id;
            $replies = EngagementStats::commentReadsEnabled() ? DB::table('comment_engagement_stats')->where('comment_id', $rootId)->value('replies_count') : null;
            $replies ??= Comment::query()->where('parent_id', $rootId)->where('post_id', $post->id)->visible()->count();
            return response()->json(['deleted' => true, 'post_comments_count' => (int) $count,
                'root_replies_count' => (int) $replies, 'thread_retained' => $comment->parent_id === null && (int) $replies > 0]);
        }, 3);
    }

    /** Use the already loaded profile; never expose a field outside its audience. */
    private function commentAvatar(?User $author, ?User $viewer): ?string
    {
        return MemberProfileAccess::allows($author, $viewer)
            && ProfileFieldPrivacy::visible($author->profile, 'profile_photo_url', $viewer, $author->id)
            ? $author->profile->avatar_path : null;
    }

    /** Shared serializer for ordinary and newly approved comments. */
    private function commentResult(Comment $comment, Request $request): array
    {
        $visible = $comment->isVisible();
        $summary = $visible ? EngagementStats::commentSummary($comment->id) : ['count' => 0, 'replies_count' => 0, 'version' => null];
        $reaction = $visible ? DB::table('comment_likes')->where('comment_id', $comment->id)->where('user_id', $request->user()->id)->value('type') : null;
        $postCount = null;
        $rootCount = null;
        if ($visible) {
            if (EngagementStats::readsEnabled()) $postCount = DB::table('post_engagement_stats')->where('post_id', $comment->post_id)->value('comments_count');
            if ($postCount === null) $postCount = Comment::query()->visible()->where('post_id', $comment->post_id)->count();
            if ($comment->parent_id !== null) {
                if (EngagementStats::commentReadsEnabled()) $rootCount = DB::table('comment_engagement_stats')->where('comment_id', $comment->parent_id)->value('replies_count');
                if ($rootCount === null) $rootCount = Comment::query()->visible()->where('parent_id', $comment->parent_id)->count();
            }
        }

        return [
            'id' => $comment->id, 'viewer_is_author' => $request->user()->id === $comment->author_id, 'body' => $comment->body, 'mentions' => $comment->mentions,
            'media_url' => $comment->isVisible() ? $comment->media_url : null,
            'check_status' => $comment->check_status,
            'created_at' => $comment->created_at?->toIso8601String(),
            'likes_count' => $summary['count'], 'replies_count' => $summary['replies_count'], 'version' => $summary['version'],
            'post_comments_count' => $postCount === null ? null : (int) $postCount,
            'root_replies_count' => $rootCount === null ? null : (int) $rootCount,
            'viewer_liked' => $reaction === 'like', 'viewer_reaction' => $reaction,
            'author' => $comment->is_anonymous ? ['name' => 'Anonymous member'] : [
                'id' => $request->user()->id,
                'name' => $request->user()->name,
                'avatar_path' => $request->user()->loadMissing('profile')->profile?->avatar_path,
                'profile_url' => MemberProfileAccess::url($request->user(), $request->user()),
            ], 'replies' => [],
        ];
    }

    public function toggleCommentLike(Request $request, Post $post, Comment $comment, ReactToComment $action): RedirectResponse|JsonResponse
    {
        $this->ensureWritesOpen();
        if ($post->visibility === 'private') abort_unless($post->readableBy($request->user()), 404);
        abort_unless($comment->post_id === $post->id, 404);
        $result = $action->execute($request->user(), $comment, null, true);

        return $request->expectsJson()
            ? response()->json(['liked' => $result['reaction'] === 'like', 'count' => $result['count']])
            : back();
    }

    public function reactToComment(Request $request, Post $post, Comment $comment, ReactToComment $action): RedirectResponse|JsonResponse
    {
        $this->ensureWritesOpen();
        if ($post->visibility === 'private') abort_unless($post->readableBy($request->user()), 404);
        abort_unless($comment->post_id === $post->id, 404);
        $data = $request->validate(['type' => ['required', Rule::in(ReactionIconCatalog::activeTypes(true))]]);
        $result = $action->execute($request->user(), $comment, $data['type'], growth: true);

        return $request->expectsJson() ? response()->json($result) : back();
    }

    public function unreactToComment(Request $request, Post $post, Comment $comment, ReactToComment $action): RedirectResponse|JsonResponse
    {
        $this->ensureWritesOpen();
        if ($post->visibility === 'private') abort_unless($post->readableBy($request->user()), 404);
        abort_unless($comment->post_id === $post->id, 404);
        $result = $action->execute($request->user(), $comment, null);

        return $request->expectsJson() ? response()->json($result) : back();
    }

    public function react(Request $request, Post $post, ReactToPost $action): RedirectResponse|JsonResponse
    {
        $this->ensureWritesOpen();
        $data = $request->validate(['type' => ['required', Rule::in(ReactionIconCatalog::activeTypes(true))]]);
        $result = $action->execute($request->user(), $post, $data['type'], $request->expectsJson(), growth: true);
        return $request->expectsJson()
            ? response()->json($result)
            : back();
    }

    public function unreact(Request $request, Post $post, ReactToPost $action): RedirectResponse|JsonResponse
    {
        $this->ensureWritesOpen();
        $result = $action->execute($request->user(), $post, null, $request->expectsJson(), growth: true);
        return $request->expectsJson()
            ? response()->json($result)
            : back();
    }

    /** On-demand reaction tabs and bounded, cursor-stable real member rows. */
    public function reactionUsers(Request $request, Post $post): JsonResponse
    {
        $this->ensurePublic($post, $request);
        $input = $request->validate([
            'type' => ['nullable', Rule::in(ReactionIconCatalog::allTypes(true))],
            'after' => ['nullable', 'integer', 'min:1'],
        ]);

        $summary = PostReactionSummary::forPost($post->id, true);
        $counts = $summary['counts'];

        $rows = DB::table('post_reactions as r')
            ->join('users as users', 'users.id', '=', 'r.user_id')
            ->leftJoin('profiles as profile', 'profile.user_id', '=', 'users.id')
            ->where('r.post_id', $post->id)
            ->whereIn('r.type', ReactionIconCatalog::allTypes(true))
            ->when(isset($input['type']), fn ($query) => $query->where('r.type', $input['type']))
            ->when(isset($input['after']), fn ($query) => $query->where('r.id', '<', $input['after']))
            ->orderByDesc('r.id')->limit(21)
            ->get(['r.id', 'r.type', 'users.id as user_id', 'users.name', 'users.status', 'users.is_admin',
                'users.email_verified_at', 'profile.avatar_path', 'profile.visibility']);

        $hasMore = $rows->count() > 20;
        $page = $rows->take(20);

        return response()->json([
            'total' => array_sum($counts),
            'version' => $summary['version'],
            'counts' => $counts,
            'data' => $page->map(static function ($row) use ($request): array {
                $accessible = MemberProfileAccess::allowsIdentity((int) $row->user_id, $row->status, (bool) $row->is_admin,
                    ! config('pmwaypoint.email_verification_required') || $row->email_verified_at !== null,
                    $row->visibility, $request->user());
                $publicProfile = $accessible && $row->visibility === 'public';

                return [
                    'id' => (int) $row->id,
                    'type' => $row->type,
                    'name' => $row->name,
                    'avatar_url' => $publicProfile ? ProfileMediaUrl::for($row->avatar_path, 'avatar') : null,
                    'profile_url' => $accessible ? route('members.show', ['member' => $row->user_id], false) : null,
                ];
            })->values()->all(),
            'next_cursor' => $hasMore ? (int) $page->last()->id : null,
        ])->header('Cache-Control', 'private, no-store');
    }

    /** Paginate one root's replies; never return the complete thread in one request. */
    public function replies(Request $request, Post $post, Comment $comment): JsonResponse
    {
        $this->ensurePublic($post, $request);
        abort_unless($comment->post_id === $post->id && $comment->parent_id === null
            && Comment::query()->whereKey($comment->id)->threadRoots()->notReportedBy($request->user()?->id)->exists(), 404);
        $data = $request->validate(['after' => ['nullable', 'integer', 'min:1']]);
        $after = null;
        if (isset($data['after'])) {
            $after = $comment->replies()->whereKey($data['after'])->first();
            abort_unless($after, 422, 'Invalid reply cursor.');
        }

        $query = $comment->replies()->visible()->notReportedBy($request->user()?->id)->with([
            'author:id,name,status,is_admin,email_verified_at', 'author.profile:id,user_id,avatar_path,visibility,field_visibility',
        ])->withEngagement();
        if ($after) {
            $query->where(fn ($builder) => $builder->where('created_at', '>', $after->created_at)
                ->orWhere(fn ($same) => $same->where('created_at', '=', $after->created_at)
                    ->where('id', '>', $after->id)));
        }
        $rows = $query->orderBy('created_at')->orderBy('id')->limit(6)->get();
        $hasMore = $rows->count() > 5;
        $rows = $rows->take(5);
        $reactions = $request->user() && $rows->isNotEmpty()
            ? DB::table('comment_likes')->where('user_id', $request->user()->id)
                ->whereIn('comment_id', $rows->pluck('id'))->pluck('type', 'comment_id')
            : collect();
        $viewer = $request->user();
        $growthCounts=\App\Domain\Community\Queries\GrowthConversations::reactionCounts($rows->pluck('id')->all());

        return response()->json([
            'data' => $rows->map(fn (Comment $reply) => [
                'id' => $reply->id, 'growth_counts'=>$growthCounts[$reply->id]??[], 'viewer_is_author' => $viewer?->id === $reply->author_id, 'body' => $reply->body, 'mentions' => $reply->mentions, 'media_url' => $reply->media_url,
                'created_at' => $reply->created_at?->toIso8601String(),
                'likes_count' => (int) $reply->likes_count,
                'version' => $reply->engagement_version === null ? null : (int) $reply->engagement_version,
                'viewer_liked' => $reactions->get($reply->id) === 'like',
                'viewer_reaction' => $reactions->get($reply->id),
                'author' => $reply->is_anonymous ? ['name' => 'Anonymous member'] : [
                    'id' => $reply->author_id,
                    'name' => $reply->author?->name ?? 'Member',
                    'profile_url' => MemberProfileAccess::url($reply->author, $viewer),
                    'avatar_path' => $this->commentAvatar($reply->author, $viewer),
                ],
                'replies' => [],
            ])->values()->all(),
            'has_more' => $hasMore,
        ]);
    }

    public function save(Request $request, Post $post): RedirectResponse|JsonResponse
    {
        $this->ensurePublic($post, $request);
        DB::table('post_saves')->insertOrIgnore(['post_id' => $post->id, 'user_id' => $request->user()->id, 'created_at' => now(), 'updated_at' => now()]);
        return $request->expectsJson() ? response()->json(['saved' => true]) : back();
    }

    public function unsave(Request $request, Post $post): RedirectResponse|JsonResponse
    {
        $post->saves()->where('user_id', $request->user()->id)->delete();
        return $request->expectsJson() ? response()->json(['saved' => false]) : back();
    }
}
