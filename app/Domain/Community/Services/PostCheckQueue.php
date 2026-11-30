<?php

namespace App\Domain\Community\Services;

use App\Domain\AI\Jobs\CheckCommunityPost;
use App\Domain\AI\Services\PostContentCheckService;
use App\Models\Post;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Bus;
use Illuminate\Support\Facades\Log;
use Throwable;

/** Must be called inside the same transaction that marks the post pending. */
final class PostCheckQueue
{
    public function dispatch(Post $post): void
    {
        DB::table('post_check_runs')->insertOrIgnore([
            'post_id' => $post->id, 'check_version' => $post->check_version,
            'status' => 'queued', 'model' => PostContentCheckService::selectedModel(),
            'created_at' => now(), 'updated_at' => now(),
        ]);
        DB::afterCommit(static function () use ($post): void {
            $job = (new CheckCommunityPost($post->id, $post->check_version))->onQueue(config('pm-ai.post_check_queue', 'ai-editorial'));
            try {
                Bus::dispatch($job);
            } catch (Throwable $exception) {
                // The post is already committed. Do not propagate a queue/provider error to the composer.
                DB::table('post_check_runs')->where('post_id', $post->id)->where('check_version', $post->check_version)
                    ->whereIn('status', ['queued', 'running'])->update(['status' => 'failed', 'error_code' => 'POST_CHECK_DISPATCH_FAILED', 'updated_at' => now()]);
                $job->failed($exception);
                Log::warning('Community post check dispatch failed.', ['post_id' => $post->id, 'exception_type' => $exception::class]);
            }
        });
    }
}
