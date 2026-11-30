<?php

namespace App\Domain\AI\Jobs;

use App\Domain\AI\Services\CommunitySafetySignals;
use App\Domain\AI\Services\PostCheckBudget;
use App\Domain\AI\Services\PostContentCheckService;
use App\Domain\Community\Services\EngagementStats;
use App\Domain\Community\Media\CommunityImageVariants;
use App\Domain\Community\Services\PostCheckPolicy;
use App\Models\Comment;
use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Bus\Dispatchable;
use Illuminate\Queue\InteractsWithQueue;
use Illuminate\Queue\SerializesModels;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use RuntimeException;
use Throwable;

/** Comments and replies are hidden until automated safety checks approve them. */
final class CheckCommunityComment implements ShouldQueue
{
    use Dispatchable, InteractsWithQueue, Queueable, SerializesModels;

    public int $tries = 3;
    public int $timeout = 90;
    public array $backoff = [15, 60, 180];

    public ?int $revision = null;

    public function __construct(public int $commentId, ?int $revision = null)
    {
        $this->revision = $revision;
    }

    public function handle(PostContentCheckService $checker, PostCheckPolicy $policy): void
    {
        if (config('community.engagement_write_gate')) {
            $this->release(60);
            return;
        }
        $comment = Comment::query()->with(['post:id,body,status', 'parent:id,post_id,parent_id,body,check_status,deleted_at'])
            ->find($this->commentId);
        if (! $comment || $comment->check_status !== 'pending_check' || ($this->revision !== null && $this->revision !== (int) $comment->check_version)) return;
        $run = DB::table('comment_check_runs')->where('comment_id', $comment->id)->first();
        if (! $run || ! app(PostCheckBudget::class)->claim('comment_check_runs', $run->id)) return;

        try {
            $bytes = null;
            $mime = null;
            if ($comment->media_path) {
                $name = basename($comment->media_path);
                if (! preg_match('/\A[A-Za-z0-9_-]+\.(?:jpg|jpeg|png|webp)\z/iD', $name)
                    || $comment->media_path !== 'comment-media/'.$name) {
                    throw new RuntimeException('POST_CHECK_INVALID_IMAGE');
                }
                $disk = Storage::disk('local');
                if (! $disk->exists($comment->media_path)) {
                    throw new RuntimeException('POST_CHECK_IMAGE_MISSING');
                }
                $bytes = $disk->get($comment->media_path);
                $mime = match (strtolower(pathinfo($name, PATHINFO_EXTENSION))) {
                    'png' => 'image/png', 'webp' => 'image/webp', default => 'image/jpeg',
                };
            }
            $signals = app(CommunitySafetySignals::class)
                ->forText($comment->body, $comment->author_id, null, $comment->id);
            $result = $checker->inspect($comment->body, $bytes, $mime, [
                'post_excerpt' => $comment->post?->body ?? '',
                'parent_comment' => $comment->parent?->isVisible() ? $comment->parent->body : '',
                'signals' => $signals, 'run_table' => 'comment_check_runs', 'run_id' => $run->id,
            ]);
            $cost = round(($result['input_tokens'] * 0.05 + $result['output_tokens'] * 0.40) / 1000000, 8);
            DB::transaction(function () use ($comment, $run, $result, $policy, $cost): void {
                if (config('community.engagement_write_gate')) throw new RuntimeException('POST_CHECK_OUTCOME_UNKNOWN');
                EngagementStats::lockMember($comment->author_id);
                $post = \App\Models\Post::withTrashed()->whereKey($comment->post_id)->lockForUpdate()->first();
                if (! $post) return;
                $locked = Comment::withTrashed()->whereKey($comment->id)->first();
                if (! $locked) return;
                $locked = EngagementStats::lockComment($locked);
                if ($locked->trashed() || $locked->check_status !== 'pending_check' || (int) $locked->check_version !== (int) $comment->check_version) return;
                if ($result['violates']) {
                    $locked->check_status = 'restricted';
                    $locked->check_reason = $result['reason'];
                    $policy->recordCommentViolation($locked->id, $locked->author_id, $result['category']);
                } elseif ($result['needs_review']) {
                    // Fail closed without attributing a confirmed violation or recording a strike.
                    $locked->check_status = 'restricted';
                    $locked->check_reason = 'Your comment could not be cleared by the automated community safety checks. Please revise it and try again.';
                } else {
                    $locked->check_status = 'approved';
                    $locked->check_reason = null;
                    DB::afterCommit(static function () use ($locked): void {
                        if ($locked->isVisible()) app(\App\Domain\Notifications\ActivityNotifier::class)->forComment($locked);
                        app(CommunityImageVariants::class)->queue('local', $locked->media_path);
                    });
                }
                $locked->checked_at = now();
                $locked->save();
                DB::table('comment_check_runs')->where('id', $run->id)->update([
                    'status' => 'completed', 'input_tokens' => $result['input_tokens'],
                    'output_tokens' => $result['output_tokens'], 'cost_usd' => $cost,
                    'updated_at' => now(),
                ]);
            }, 3);
        } catch (Throwable $exception) {
            DB::table('comment_check_runs')->where('id', $run->id)->update([
                'status' => 'failed', 'error_code' => mb_substr($exception->getMessage(), 0, 40),
                'updated_at' => now(),
            ]);
            if (in_array($exception->getMessage(), ['POST_CHECK_KEY_DENIED', 'POST_CHECK_MODERATION_DENIED', 'POST_CHECK_NOT_CONFIGURED', 'POST_CHECK_OUTCOME_UNKNOWN', 'PROVIDER_STATUS_UNKNOWN', 'POST_CHECK_INVALID_RESULT', 'POST_CHECK_REVIEW_INCOMPLETE'], true)) { if ($this->job) $this->fail($exception); else $this->failed($exception); return; }
            throw $exception;
        }
    }

    public function failed(?Throwable $exception): void
    {
        if (config('community.engagement_write_gate')) {
            // Preserve the pending record for operator replay after the gate opens.
            return;
        }
        DB::transaction(function (): void {
            $comment = Comment::query()->find($this->commentId);
            if (! $comment) return;
            EngagementStats::lockMember($comment->author_id);
            EngagementStats::lockPost($comment->post_id);
            $locked = EngagementStats::lockComment($comment);
            if ($locked->trashed() || $locked->check_status !== 'pending_check' || ($this->revision !== null && $this->revision !== (int) $locked->check_version)) return;
            $locked->forceFill(['check_status' => 'check_error', 'check_reason' => 'We could not check your comment. Please try again.'])->save();
        }, 3);
    }
}
