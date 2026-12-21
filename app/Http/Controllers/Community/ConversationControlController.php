<?php

namespace App\Http\Controllers\Community;

use App\Domain\Community\Queries\GrowthConversations;
use App\Domain\Community\Services\EngagementStats;
use App\Domain\Community\Services\PostCheckPolicy;
use App\Models\Comment;
use App\Models\Post;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

final class ConversationControlController
{
    public function options(): JsonResponse
    {
        return response()->json(['formats' => GrowthConversations::FORMATS, 'topics' => GrowthConversations::topics()]);
    }

    public function close(Request $request, Post $post): JsonResponse
    {
        $data = $request->validate(['closed' => ['required', 'boolean']]);
        DB::transaction(function () use ($request, $post, $data) {
            $locked = EngagementStats::lockAccessiblePost($post->id, $request->user());
            abort_unless((int) $locked->author_id === (int) $request->user()->id, 403);
            $locked->forceFill(['comments_closed' => (bool) $data['closed']])->save();
        }, 3);

        return response()->json(['closed' => (bool) $data['closed']]);
    }

    public function highlight(Request $request, Post $post, Comment $comment): JsonResponse
    {
        $data = $request->validate(['highlighted' => ['required', 'boolean']]);
        DB::transaction(function () use ($request, $post, $comment, $data) {
            $locked = EngagementStats::lockAccessiblePost($post->id, $request->user());
            abort_unless((int) $locked->author_id === (int) $request->user()->id, 403);
            abort_unless(in_array($locked->topic, GrowthConversations::formatsFor('Question'), true), 422);
            $answer = Comment::query()->whereKey($comment->id)->where('post_id', $locked->id)->whereNull('parent_id')
                ->visible()->notReportedBy($request->user()->id)->lockForUpdate()->firstOrFail();
            if ((bool) $data['highlighted']) {
                Comment::query()->where('post_id', $locked->id)->where('is_highlighted', true)->where('id', '!=', $answer->id)->update(['is_highlighted' => false]);
            }
            $answer->forceFill(['is_highlighted' => (bool) $data['highlighted']])->save();
        }, 3);

        return response()->json(['highlighted' => (bool) $data['highlighted']]);
    }

    public function edit(Request $request, Post $post, Comment $comment): JsonResponse
    {
        $data = $request->validate(['body' => ['required', 'string', 'min:2', 'max:2000']]);
        $text = trim($data['body']);
        abort_if(mb_strlen($text) < 2, 422);
        DB::transaction(function () use ($request, $post, $comment, $text) {
            $locked = EngagementStats::lockAccessiblePost($post->id, $request->user());
            $record = Comment::query()->where('post_id', $locked->id)->whereKey($comment->id)->visible()->lockForUpdate()->firstOrFail();
            abort_unless((int) $record->author_id === (int) $request->user()->id, 403);
            abort_if(DB::table('post_reports')->where('post_id', $locked->id)->where('comment_id', $record->id)->where('status', 'pending')->exists(), 403, 'This comment is awaiting review.');
            app(PostCheckPolicy::class)->assertCanContribute($request->user()->id);
            // Do not carry stale offsets, links, or mention notifications across an edit.
            $record->forceFill(['body' => $text, 'mentions' => null])->save();
        }, 3);

        return response()->json(['body' => $text]);
    }
}
