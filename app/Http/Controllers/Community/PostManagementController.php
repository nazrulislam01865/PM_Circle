<?php

namespace App\Http\Controllers\Community;

use App\Http\Controllers\Controller;
use App\Http\Requests\Community\UpdatePostRequest;
use App\Domain\Community\Services\PostCheckPolicy;
use App\Domain\Community\Services\PostCheckMedia;
use App\Domain\Community\Media\CommunityImageVariants;
use App\Domain\Community\Queries\PostCheckFeed;
use App\Models\Post;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use App\Http\Requests\Community\ReportContentRequest;

final class PostManagementController extends Controller
{
    private function own(Request $request, Post $post): void
    {
        abort_unless($request->user() && $post->author_id === $request->user()->id
            && $post->status === 'published', 403);
    }

    private function visible(Request $request, Post $post): void
    {
        abort_unless($post->status === 'published' && (
            $post->visibility === 'public'
            || ($post->visibility === 'members' && $request->user()?->onboarding_step >= 3)
            || ($post->visibility === Post::ONLY_ME && $request->user()?->id === $post->author_id)
        ), 404);
    }

    public function update(UpdatePostRequest $request, Post $post): RedirectResponse|JsonResponse
    {
        $this->own($request, $post);
        app(PostCheckPolicy::class)->assertCanContribute($request->user()->id);
        return DB::transaction(function () use ($request, $post) {
            $locked = Post::query()->whereKey($post->id)->lockForUpdate()->firstOrFail();
            $this->own($request, $locked);
            abort_if(DB::table('post_reports')->where('post_id', $locked->id)->whereNull('comment_id')
                ->where('status', 'pending')->exists(), 403, 'This post is awaiting administrator review.');
            return $this->updateLegacy($request, $locked);
        });
    }

    private function updateLegacy(UpdatePostRequest $request, Post $post): RedirectResponse|JsonResponse
    {
        $data = $request->validated();
        $oldImage = $post->getRawOriginal('image_path');
        $newImage = null;
        $manualReview = (bool) $post->is_anonymous;
        $disk = ($manualReview || Post::hasPrivateMedia($post->visibility)) ? 'local' : 'public';
        if ($request->hasFile('image')) {
            $newImage = $request->file('image')->store($manualReview ? 'post-check-images' : (Post::hasPrivateMedia($post->visibility) ? 'post-images-private' : 'post-images'), $disk);
            abort_unless($newImage, 422, 'Unable to save the uploaded image.');
        }

        try {
            if (array_key_exists('title', $data)) $post->title=$data['title'];
            if (array_key_exists('topic', $data)) $post->topic=$data['topic'];
            if (array_key_exists('growth_topic', $data) && ($post->tags[0]??null) !== $data['growth_topic']) $post->tags=$data['growth_topic']?[$data['growth_topic']]:[];
            $post->body = trim((string) ($data['body'] ?? ''));
            if ($newImage) {
                $post->image_path = $manualReview ? '/posts/'.$post->id.'/check-media/'.basename($newImage) : (Post::hasPrivateMedia($post->visibility) ? '/posts/'.$post->id.'/media/'.basename($newImage) : '/post-media/'.basename($newImage));
            } elseif ($request->boolean('remove_image')) {
                $post->image_path = null;
            }
            if ($post->body === '' && ! $post->image_path) {
                throw \Illuminate\Validation\ValidationException::withMessages(['body' => 'Add text or an image.']);
            }
            if ($manualReview) {
                $post->status = 'pending_review';
                $post->published_at = null;
                $post->check_reason = 'Awaiting administrator review.';
            }
            $post->save();
        } catch (\Throwable $exception) {
            if ($newImage) Storage::disk($disk)->delete($newImage);
            throw $exception;
        }

        if ($oldImage && ($newImage || $request->boolean('remove_image'))) {
            DB::afterCommit(fn () => app(PostCheckMedia::class)->delete($oldImage, $post->id));
        }
        if ($newImage && ! $manualReview) {
            DB::afterCommit(fn () => app(CommunityImageVariants::class)->queue($disk, $newImage));
        }

        return $request->expectsJson()
            ? response()->json(['title'=>$post->title,'topic'=>$post->topic,'tags'=>$post->tags ?? [],'body' => $post->body, 'image_path' => $post->image_path, 'status' => $post->status])
            : back()->with('status', $manualReview ? 'Post submitted for administrator review.' : 'Post updated.');
    }

    /** Lightweight, private polling contract. No public visibility or member details leak. */
    public function checkFeed(Request $request, PostCheckFeed $feed): JsonResponse
    {
        $viewer = $request->user();
        abort_unless($viewer && $viewer->onboarding_step >= 3, 403);
        $data = $request->validate(['before' => ['nullable', 'integer', 'min:1']]);
        return response()->json($feed->forMember($viewer->id, isset($data['before']) ? (int) $data['before'] : null))
            ->header('Cache-Control', 'private, no-store');
    }

    public function destroy(Request $request, Post $post): RedirectResponse|JsonResponse
    {
        abort_unless($post->author_id === $request->user()->id, 403);
        $request->validate(['confirmation' => ['required', 'string', 'regex:/\A\s*DELETE\s*\z/i']]);
        app(\App\Domain\Activity\Services\ActivityAudit::class)->deleteContent($post, (int) $request->user()->id);

        return $request->expectsJson()
            ? response()->json(['deleted' => true])
            : to_route('dashboard')->with('status', 'Post deleted.');
    }

    public function mute(Request $request, Post $post): RedirectResponse|JsonResponse
    {
        $this->own($request, $post);
        $post->forceFill(['notifications_muted_at' => $post->notifications_muted_at ? null : now()])->save();

        return $request->expectsJson()
            ? response()->json(['muted' => $post->notifications_muted_at !== null])
            : back();
    }

    public function hide(Request $request, Post $post): RedirectResponse|JsonResponse
    {
        $this->visible($request, $post);
        DB::table('post_hides')->insertOrIgnore([
            'post_id' => $post->id, 'user_id' => $request->user()->id, 'created_at' => now(),
        ]);
        return $request->expectsJson() ? response()->json(['hidden' => true]) : back();
    }

    /** Restore a post in the current member's own hidden list (idempotent). */
    public function unhide(Request $request, Post $post): RedirectResponse|JsonResponse
    {
        $this->visible($request, $post);
        DB::table('post_hides')->where('post_id', $post->id)
            ->where('user_id', $request->user()->id)->delete();

        return $request->expectsJson() ? response()->json(['hidden' => false]) : back();
    }

    public function report(ReportContentRequest $request, Post $post): RedirectResponse|JsonResponse
    {
        abort_if($post->author_id === $request->user()->id, 403, 'You cannot report your own post.');
        $data = $request->validated();
        DB::transaction(function () use ($request, $post, $data): void {
            $locked = Post::query()->whereKey($post->id)->lockForUpdate()->firstOrFail();
            abort_unless($locked->status === 'published' && (
                $locked->visibility === 'public'
                || ($locked->visibility === 'members' && $request->user()->onboarding_step >= 3
                    && $request->user()->status === 'active' && ! $request->user()->is_admin && $request->user()->hasVerifiedEmail())
            ), 404);
            $inserted = DB::table('post_reports')->insertOrIgnore([
                'post_id' => $locked->id, 'reporter_id' => $request->user()->id,
                'reason' => $data['reason'], 'details' => $data['details'] ?? null,
                'status' => 'pending', 'created_at' => now(), 'updated_at' => now(),
            ]);
            if (! $inserted) {
                abort_unless(DB::table('post_reports')->where('post_id', $locked->id)
                    ->whereNull('comment_id')->where('reporter_id', $request->user()->id)
                    ->where('status', 'pending')->exists(), 409, 'You have already reported this post and a decision was recorded.');
            } else {
                app(\App\Domain\Notifications\ActivityNotifier::class)->forNewReport($locked->id, null, $request->user()->id);
            }
        }, 3);
        return $request->expectsJson()
            ? response()->json(['reported' => true, 'hidden' => true], 201)
            : to_route('dashboard')->with('status', 'Report submitted. The post is hidden from your view pending review.');
    }
}
