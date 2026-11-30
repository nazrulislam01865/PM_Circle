<?php

namespace App\Domain\Activity\Services;

use App\Domain\Activity\Queries\MemberActivityFeed;
use App\Domain\Community\Services\EngagementStats;
use App\Models\Comment;
use App\Models\Post;
use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\DB;
use RuntimeException;

final class ActivityAudit
{
    public function __construct(private readonly MemberActivityFeed $feed) {}

    /** Serialize clears and commit the checkpoint and audit event together. */
    public function clear(int $memberId, string $requestId): void
    {
        DB::transaction(function () use ($memberId, $requestId): void {
            DB::table('users')->where('id', $memberId)->lockForUpdate()->first();
            if (DB::table('activity_audit_events')->where('actor_id', $memberId)->where('request_id', $requestId)->exists()) {
                return;
            }
            $now = now();
            DB::table('member_activity_visibility')->upsert([[
                'user_id' => $memberId,
                'hidden_before' => $now,
                'boundary_ids' => json_encode($this->feed->boundaryIds($memberId, CarbonImmutable::instance($now)), JSON_THROW_ON_ERROR),
                'created_at' => $now,
                'updated_at' => $now,
            ]], ['user_id'], ['hidden_before', 'boundary_ids', 'updated_at']);
            DB::table('activity_audit_events')->insert([
                'actor_id' => $memberId, 'member_id' => $memberId,
                'event' => 'history_cleared', 'request_id' => $requestId, 'occurred_at' => $now,
            ]);
        }, 3);
    }

    /** Keep the original content via the existing soft-delete lifecycle. */
    public function deleteContent(Post|Comment $content, int $actorId, bool $retainReplies = false): void
    {
        DB::transaction(function () use ($content, $actorId, $retainReplies): void {
            if ($content instanceof Comment) {
                EngagementStats::lockMember((int) $content->author_id);
                EngagementStats::lockPost((int) $content->post_id);
                $locked = EngagementStats::lockComment($content);
            } else {
                $locked = EngagementStats::lockPost((int) $content->id);
            }
            if ($locked->trashed()) {
                return;
            }
            if ($retainReplies && $locked instanceof Comment && $locked->parent_id === null && EngagementStats::locallyVisible($locked)) {
                // Write under the same locks, before the existing lifecycle computes its counter delta.
                DB::table('comments')->where('id', $locked->id)->update(['thread_retained' => true]);
                $locked->thread_retained = true;
            }
            if (! $locked->delete()) {
                throw new RuntimeException('Content deletion did not complete.');
            }
            DB::table('activity_audit_events')->insert([
                'actor_id' => $actorId,
                'member_id' => (int) $locked->author_id ?: $actorId,
                'event' => $locked instanceof Comment ? 'comment_deleted' : 'post_deleted',
                'subject_id' => $locked->id,
                'occurred_at' => now(),
            ]);
        }, 3);
    }
}
