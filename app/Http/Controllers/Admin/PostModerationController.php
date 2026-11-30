<?php

namespace App\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Models\Post;
use App\Models\Comment;
use App\Domain\Community\Services\PostCheckMedia;
use App\Domain\Community\Media\CommunityImageVariants;
use App\Domain\Community\Services\PostCheckPolicy;
use App\Domain\Community\Services\EngagementStats;
use Illuminate\Support\Facades\Storage;
use Symfony\Component\HttpFoundation\BinaryFileResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;
use Inertia\Inertia;
use Inertia\Response;

final class PostModerationController extends Controller
{
    public function index(Request $request): Response
    {
        $tab = $request->query('tab') === 'resolved' ? 'resolved' : 'pending';
        return Inertia::render('admin/PostModeration', [
            'reportTab' => $tab,
            'pendingComments' => Comment::query()->where('check_status', 'pending_review')
                ->with('author:id,name')->select(['id', 'post_id', 'author_id', 'body',
                    'media_path', 'check_reason', 'created_at'])->latest('id')->limit(30)->get()
                ->map(fn (Comment $comment) => [
                    'id' => $comment->id, 'post_id' => $comment->post_id,
                    'author_name' => $comment->author?->name ?? 'Member',
                    'body' => $comment->body, 'reason' => $comment->check_reason,
                    'has_image' => (bool) $comment->media_path,
                    'created_at' => $comment->created_at,
                ]),
            'pendingPosts' => Post::query()->where('status', 'pending_review')
                ->with('author:id,name')
                ->select(['id', 'author_id', 'body', 'image_path', 'topic', 'visibility', 'created_at'])
                ->latest('id')->limit(30)->get()
                ->map(fn (Post $post) => [
                    'id' => $post->id, 'body' => $post->body, 'topic' => $post->topic,
                    'visibility' => $post->visibility, 'created_at' => $post->created_at,
                    'author' => $post->author ? ['name' => $post->author->name] : null,
                    'has_image' => (bool) $post->getRawOriginal('image_path'),
                ]),
            'reports' => DB::table('post_reports as reports')
                ->join('posts', 'posts.id', '=', 'reports.post_id')
                ->leftJoin('comments', 'comments.id', '=', 'reports.comment_id')
                ->join('users as reporters', 'reporters.id', '=', 'reports.reporter_id')
                ->leftJoin('users as authors', 'authors.id', '=', DB::raw('COALESCE(comments.author_id, posts.author_id)'))
                ->select('reports.id', 'reports.comment_id', 'reports.reason', 'reports.details', 'reports.status', 'reports.created_at', 'reports.decision_reason',
                    'posts.id as post_id', 'posts.title', 'reporters.name as reporter_name', 'authors.name as author_name')
                ->selectRaw('CASE WHEN reports.comment_id IS NULL THEN posts.body ELSE comments.body END AS post_body')
                ->selectRaw('CASE WHEN reports.comment_id IS NULL THEN posts.deleted_at ELSE COALESCE(posts.deleted_at, comments.deleted_at) END AS removed_at')
                ->selectRaw('CASE WHEN (reports.comment_id IS NULL AND posts.image_path IS NOT NULL) OR (reports.comment_id IS NOT NULL AND comments.media_path IS NOT NULL) THEN 1 ELSE 0 END AS has_image')
                ->when($tab === 'pending', fn ($q) => $q->where('reports.status', 'pending'), fn ($q) => $q->where('reports.status', '!=', 'pending'))
                ->orderByDesc('reports.created_at')->orderByDesc('reports.id')->paginate(20)->withQueryString(),
        ]);
    }

    public function reviewPost(Request $request, Post $post, PostCheckMedia $media): RedirectResponse
    {
        $data = $request->validate(['decision' => ['required', Rule::in(['approve', 'reject'])]]);
        abort_unless($post->status === 'pending_review', 404);
        $oldPath = $post->getRawOriginal('image_path');
        DB::transaction(function () use ($post, $data, $media): void {
            $locked = Post::query()->whereKey($post->id)->lockForUpdate()->firstOrFail();
            abort_unless($locked->status === 'pending_review', 409);
            if ($data['decision'] === 'approve') $media->approve($locked);
            $locked->forceFill([
                'status' => $data['decision'] === 'approve' ? 'published' : 'rejected',
                'published_at' => $data['decision'] === 'approve' ? now() : null,
            ])->save();
            // A human-confirmed rejection of flagged content is a confirmed violation.
            // Older non-AI review items without a check version are not penalized.
            if ($data['decision'] === 'reject' && $locked->check_version > 0) {
                app(PostCheckPolicy::class)->recordViolation(
                    $locked->id, $locked->check_version, $locked->author_id,
                    $locked->check_category ?: 'manual_review',
                );
            }
        }, 3);
        if ($data['decision'] === 'approve') $media->cleanupApproved($post, $oldPath);
        return back()->with('status', 'Post review recorded.');
    }

    /** Admin-only access to staged/approved review imagery. */
    public function reviewPostMedia(Post $post, PostCheckMedia $media): \Illuminate\Http\Response
    {
        abort_unless($post->status === 'pending_review' && $post->getRawOriginal('image_path'), 404);
        [$bytes, $mime] = $media->bytes($post);
        abort_unless(is_string($bytes) && is_string($mime), 404);
        return response($bytes, 200, [
            'Content-Type' => $mime, 'Cache-Control' => 'private, no-store',
            'X-Content-Type-Options' => 'nosniff',
        ]);
    }

    /** Human review for genuinely ambiguous comment/reply classifications. */
    public function reviewComment(Request $request, Comment $comment): RedirectResponse
    {
        $data = $request->validate(['decision' => ['required', Rule::in(['approve', 'reject'])]]);
        DB::transaction(function () use ($comment, $data): void {
            abort_if(config('community.engagement_write_gate'), 503, 'Community engagement is temporarily paused.', ['Retry-After' => '60']);
            EngagementStats::lockMember($comment->author_id);
            EngagementStats::lockPost($comment->post_id);
            $locked = EngagementStats::lockComment($comment);
            abort_if($locked->trashed(), 404);
            abort_unless($locked->check_status === 'pending_review', 404);
            $locked->check_status = $data['decision'] === 'approve' ? 'approved' : 'restricted';
            $locked->checked_at = now();
            $locked->check_reason = $data['decision'] === 'approve' ? null
                : ($locked->check_reason ?: 'Restricted after administrator review.');
            if ($data['decision'] === 'approve' && $locked->isVisible()) {
                DB::afterCommit(static fn () => app(\App\Domain\Notifications\ActivityNotifier::class)
                    ->forComment($locked));
            }
            $locked->save();
            if ($data['decision'] === 'reject') {
                app(PostCheckPolicy::class)->recordCommentViolation(
                    $locked->id, $locked->author_id, 'manual_review',
                );
            }
        }, 3);
        if ($data['decision'] === 'approve') {
            app(CommunityImageVariants::class)->queue('local', $comment->media_path);
        }
        return back()->with('status', 'Comment review recorded.');
    }

    public function reviewCommentMedia(Comment $comment): BinaryFileResponse
    {
        abort_unless($comment->check_status === 'pending_review' && $comment->media_path, 404);
        $name = basename($comment->media_path);
        abort_unless(preg_match('/\A[A-Za-z0-9_-]+\.(?:jpg|jpeg|png|webp)\z/iD', $name)
            && $comment->media_path === 'comment-media/'.$name, 404);
        $disk = Storage::disk('local');
        abort_unless($disk->exists($comment->media_path), 404);
        return response()->file($disk->path($comment->media_path), [
            'Content-Type' => match (strtolower(pathinfo($name, PATHINFO_EXTENSION))) {
                'png' => 'image/png', 'webp' => 'image/webp', default => 'image/jpeg',
            }, 'Cache-Control' => 'private, no-store', 'X-Content-Type-Options' => 'nosniff',
        ]);
    }

    public function reportMedia(int $report, PostCheckMedia $media): \Illuminate\Http\Response|BinaryFileResponse
    {
        $row = DB::table('post_reports')->where('id', $report)->first();
        abort_unless($row, 404);
        if ($row->comment_id) {
            $comment = Comment::withTrashed()->where('post_id', $row->post_id)->findOrFail($row->comment_id);
            $name = basename((string) $comment->media_path);
            abort_unless(preg_match('/\A[A-Za-z0-9_-]+\.(?:jpg|jpeg|png|webp|gif)\z/iD', $name)
                && $comment->media_path === 'comment-media/'.$name, 404);
            $disk = Storage::disk('local');
            abort_unless($disk->exists($comment->media_path), 404);
            return response()->file($disk->path($comment->media_path), ['Cache-Control' => 'private, no-store', 'X-Content-Type-Options' => 'nosniff']);
        }
        $post = Post::withTrashed()->findOrFail($row->post_id);
        try { [$bytes, $mime] = $media->bytes($post); }
        catch (\RuntimeException) { abort(404); }
        abort_unless(is_string($bytes) && is_string($mime), 404);
        return response($bytes, 200, ['Content-Type' => $mime, 'Cache-Control' => 'private, no-store', 'X-Content-Type-Options' => 'nosniff']);
    }

    public function update(Request $request, int $report): RedirectResponse
    {
        $data = $request->validate(['decision' => ['required', Rule::in(['keep', 'delete'])], 'decision_reason' => ['required', 'string', 'min:3', 'max:1000']]);
        $target = DB::table('post_reports')->where('id', $report)->first();
        abort_unless($target, 404);
        DB::transaction(function () use ($request, $data, $target): void {
            // Lock the content before its reports; serialize all decisions and new submissions.
            $comment = $target->comment_id ? Comment::withTrashed()->findOrFail($target->comment_id) : null;
            if ($comment) EngagementStats::lockMember($comment->author_id);
            $post = Post::withTrashed()->whereKey($target->post_id)->lockForUpdate()->firstOrFail();
            if ($comment) $comment = Comment::withTrashed()->whereKey($comment->id)->lockForUpdate()->firstOrFail();
            $row = DB::table('post_reports')->where('id', $target->id)->lockForUpdate()->first();
            abort_unless($row, 404);
            if ($row->status !== 'pending') return;
            $content = $comment ?? $post;
            if ($data['decision'] === 'keep' && ($content->trashed() || $post->trashed())) {
                throw \Illuminate\Validation\ValidationException::withMessages(['decision' => 'This content has already been removed. Record the removal decision instead.']);
            }
            $removed = $data['decision'] === 'delete';
            if ($removed && ! $content->trashed()) {
                app(\App\Domain\Activity\Services\ActivityAudit::class)->deleteContent($content, (int) $request->user()->id);
            }
            $reports = DB::table('post_reports')->where('post_id', $post->id)->where('status', 'pending');
            $comment ? $reports->where('comment_id', $comment->id) : $reports->whereNull('comment_id');
            $pending = $reports->get(['id', 'reporter_id']);
            $reason = trim($data['decision_reason']);
            $reports->update(['status' => $removed ? 'deleted' : 'kept', 'decision_reason' => $reason,
                'reviewed_by' => $request->user()->id, 'reviewed_at' => now(), 'updated_at' => now()]);
            $kind = $comment ? 'comment' : 'post';
            foreach ($pending as $item) {
                app(\App\Domain\Notifications\ActivityNotifier::class)->forReportDecision((int) $item->reporter_id, (int) $item->id, $kind, $removed, $reason);
            }
        }, 3);
        return back()->with('status', 'Report decision recorded.');
    }
}
