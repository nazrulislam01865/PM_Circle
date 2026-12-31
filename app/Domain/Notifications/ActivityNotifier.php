<?php

namespace App\Domain\Notifications;

use App\Jobs\BroadcastNotificationUpdate;
use App\Models\Comment;
use App\Models\Post;
use App\Models\ScenarioResponse;
use App\Models\User;
use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Str;
use Throwable;

/** Persist user activity once; WebSockets are optional delivery, never the source of truth. */
final class ActivityNotifier
{
    public function forFollow(User $follower, User $followed): void
    {
        $this->send($followed->id, $follower->id, 'follow:'.$follower->id,
            'follow', $follower->name.' started following you.', route('members.show', $follower->id, false));
    }

    public function forPostReaction(User $actor, Post $post): void
    {
        if ($post->status !== 'published' || $post->notifications_muted_at) return;
        $this->send($post->author_id, $actor->id, 'post-reaction:'.$post->id.':'.$actor->id,
            'reaction', $actor->name.' reacted to your post.', route('posts.show', $post->id, false));
    }

    public function forComment(Comment $comment, ?string $actorName = null): void
    {
        if (! $comment->isVisible() || $comment->trashed()) return;
        $comment->loadMissing('post:id,author_id,status,visibility,notifications_muted_at');
        $post = $comment->post;
        // Nobody but the author can open an "Only me" post, so no one else is told about it.
        if (! $post || $post->status !== 'published' || $post->visibility === \App\Models\Post::ONLY_ME) return;
        $recipientId = $comment->parent_id
            ? (int) Comment::query()->whereKey($comment->parent_id)->value('author_id')
            : (int) $post->author_id;
        if (($recipientId === (int) $comment->author_id || $post->notifications_muted_at) && empty($comment->mentions)) return;
        $name = $comment->is_anonymous ? 'An anonymous member' : ($actorName ?? User::query()->whereKey($comment->author_id)->value('name') ?? 'A member');
        $actorId = $comment->is_anonymous ? null : $comment->author_id;
        $url = route('posts.show', $post->id, false).'#comment-'.$comment->id;
        $mentioned = array_unique(array_map('intval', array_column($comment->mentions ?? [], 'id')));
        foreach ($mentioned as $id) {
            if ($id === (int) $comment->author_id || ($post->notifications_muted_at && $id === (int) $post->author_id)) continue;
            // Do not notify a member about content they cannot access or have hidden.
            if (! Post::query()->whereKey($post->id)->notHiddenBy($id)->exists()
                || ! Comment::query()->whereKey($comment->id)->notReportedBy($id)->exists()) continue;
            $this->send($id, $actorId, 'comment:'.$comment->id, 'mention',
                $name.' mentioned you in a comment.', $url, $post->visibility === 'members');
        }
        if ($recipientId !== (int)$comment->author_id && ! $post->notifications_muted_at && ! in_array($recipientId, $mentioned, true)) {
            $this->send($recipientId, $actorId, 'comment:'.$comment->id,
                $comment->parent_id ? 'reply' : 'comment',
                $name.($comment->parent_id ? ' replied to your comment.' : ' commented on your post.'), $url);
        }
    }

    public function forCommentReaction(User $actor, Comment $comment): void
    {
        if (! $comment->isVisible() || $comment->trashed()) return;
        $comment->loadMissing('post:id,status,notifications_muted_at');
        if (! $comment->post || $comment->post->status !== 'published' || $comment->post->notifications_muted_at) return;
        $this->send($comment->author_id, $actor->id, 'comment-reaction:'.$comment->id.':'.$actor->id,
            'reaction', $actor->name.' reacted to your comment.',
            route('posts.show', $comment->post_id, false).'#comment-'.$comment->id);
    }

    public function forScenarioReply(User $actor, ScenarioResponse $reply, int $recipientId, string $scenarioSlug): void
    {
        $mentioned = array_unique(array_map('intval', array_column($reply->mentions ?? [], 'id')));
        $url = route('scenarios.show', $scenarioSlug, false);
        foreach ($mentioned as $id) {
            $this->send($id, $actor->id, 'scenario-reply:'.$reply->id, 'mention', $actor->name.' mentioned you in a challenge reply.', $url);
        }
        if (! in_array($recipientId, $mentioned, true)) {
            $this->send($recipientId, $actor->id, 'scenario-reply:'.$reply->id, 'reply',
                $actor->name.' replied to your challenge response.', $url);
        }
    }

    public function forScenarioReaction(User $actor, ScenarioResponse $response, string $scenarioSlug): void
    {
        $this->send($response->user_id, $actor->id, 'scenario-reaction:'.$response->id.':'.$actor->id,
            'reaction', $actor->name.' reacted to your challenge response.',
            route('scenarios.show', $scenarioSlug, false));
    }

    public function forOwnPublishedPost(Post $post): void
    {
        if ($post->status !== 'published') return;
        $this->send($post->author_id, null, 'own-post-published:'.$post->id, 'community', 'Your post has been published.', route('posts.show', $post->id, false));
    }

    public function forCourseEnrollment(int $userId, string $slug): void
    {
        $this->send($userId, null, 'course-enrolled:'.hash('sha256', $slug), 'learning', 'You enrolled in a course. Start learning from your course page.', route('dashboard.learning.courses.show', $slug, false));
    }

    public function forLessonCompletion(int $userId, int $courseId, string $lessonKey, string $title): void
    {
        $this->send($userId, null, 'lesson-completed:'.$courseId.':'.$lessonKey, 'learning', 'You completed the lesson: '.$title, route('dashboard.learning.my-learning', [], false));
    }

    public function forCoursePracticeCompletion(int $userId, int $attempt, string $slug): void
    {
        $this->send($userId, null, 'course-practice-completed:'.$attempt, 'exam', 'Your course practice result is ready.', route('learning.courses.practice.result', ['course' => $slug, 'attempt' => $attempt], false));
    }

    public function forCourseCompletion(int $userId, int $courseId): void
    {
        $this->send($userId, null, 'course-completed:'.$courseId, 'learning', 'You completed a course. View your learning record.', route('dashboard.learning.my-learning', [], false));
    }

    /** One per published version, so a second run of the job sends nothing again. */
    public function forCourseUpdate(int $userId, int $courseId, int $version, string $title, string $summary, string $slug): void
    {
        $this->send($userId, null, 'course-updated:'.$courseId.':'.$version, 'learning',
            'Course updated: '.$title.($summary !== '' ? ' ('.$summary.')' : '').'. Your progress and notes are kept.', route('dashboard.learning.courses.show', $slug, false));
    }

    public function forPmpCompletion(int $userId, int $attempt): void
    {
        $this->send($userId, null, 'pmp-completed:'.$attempt, 'exam', 'Your PMP practice exam result is ready.', route('exams.pmp.result', ['attempt' => $attempt], false));
    }

    public function forEventRegistration(int $userId, int $eventId, string $slug): void
    {
        $this->send($userId, null, 'event-registration:'.$eventId, 'event', 'Your event registration has been recorded.', route('events.show', $slug, false));
    }

    public function forAiLimit(int $userId, string $code): void
    {
        if (! in_array($code, ['INSUFFICIENT_CREDITS', 'AI_TOKEN_LIMIT_REACHED'], true)) return;
        $message = $code === 'INSUFFICIENT_CREDITS' ? 'Your AI request could not start because your credit balance is insufficient.' : 'Your AI request could not start because your PMP token allowance is insufficient.';
        $this->send($userId, null, 'ai-limit:'.$code.':'.now('UTC')->toDateString(), 'ai_usage', $message, route('membership.index', [], false));
    }

    public function forReportDecision(int $recipientId, int $reportId, string $kind, bool $removed, string $reason): void
    {
        $title = 'Reported '.$kind.($removed ? ' removed' : ' kept');
        $inserted = DB::table('notifications')->insertOrIgnore([
            'id' => (string) Str::uuid(), 'type' => $removed ? 'report_removed' : 'report_kept',
            'notifiable_type' => User::class, 'notifiable_id' => $recipientId,
            'event_key' => 'report-decision:'.$reportId,
            'data' => json_encode(['title' => $title, 'message' => $reason, 'url' => '/dashboard/features/notifications'], JSON_THROW_ON_ERROR),
            'in_app' => true, 'read_at' => null, 'created_at' => now(), 'updated_at' => now(),
        ]);
        if ($inserted) DB::afterCommit(static function () use ($recipientId): void {
            try { BroadcastNotificationUpdate::dispatch($recipientId)->onQueue('default'); }
            catch (Throwable $exception) { Log::warning('Report notification broadcast unavailable.', ['exception_type' => $exception::class]); }
        });
    }

    /** Tell every moderator about a new report. These are admin alerts, so member preferences do not apply. */
    public function forNewReport(int $postId, ?int $commentId, int $reporterId): void
    {
        $kind = $commentId ? 'comment' : 'post';
        foreach (User::query()->where('is_admin', true)->where('status', 'active')->get() as $admin) {
            if (! \App\Support\Admin\StaffAccess::allows($admin, 'moderation.view')) continue;
            DB::table('notifications')->insertOrIgnore([
                'id' => (string) Str::uuid(), 'type' => 'report_received',
                'notifiable_type' => User::class, 'notifiable_id' => $admin->id,
                'event_key' => 'report-new:'.$postId.':'.($commentId ?? 0).':'.$reporterId,
                'data' => json_encode(['title' => 'New reported '.$kind, 'message' => 'A member reported a '.$kind.'. It is waiting for review.', 'url' => '/admin/post-reports?tab=pending'], JSON_THROW_ON_ERROR),
                'in_app' => true, 'read_at' => null, 'created_at' => now(), 'updated_at' => now(),
            ]);
        }
    }

    public function forMembership(int $userId, string $key, string $message): void
    {
        $this->send($userId, null, 'membership:'.$key, 'membership', $message, route('membership.index', [], false));
    }

    private function send(int $recipientId, ?int $actorId, string $eventKey, string $type, string $message, string $url, bool $membersOnly = false): void
    {
        if ($recipientId <= 0 || $recipientId === $actorId) return;

        try {
            // Only optional social activity uses these preferences; transactional mail and admin alerts are untouched.
            $recipient = User::query()->whereKey($recipientId)->where('status', 'active')->when($membersOnly, fn ($query) => $query->where('is_admin', false)->where('onboarding_step', '>=', 3)->when(config('pmwaypoint.email_verification_required'), fn ($query) => $query->whereNotNull('email_verified_at')))->first(['id', 'account_preferences', 'email_verified_at']);
            if (! $recipient) return;
            $preferences = $recipient->account_preferences ?? [];
            $now = CarbonImmutable::now('UTC');
            if (! ActivityPreferences::allows($preferences, $eventKey, $now)) return;
            $inApp = ($preferences['inapp'] ?? true) === true;
            // Only actually verified addresses receive optional email, even in demo mode.
            $due = $recipient->email_verified_at ? ActivityPreferences::emailDue($preferences, $now) : null;
            if (! $inApp && $due === null) return;
            // Database-level uniqueness protects against double requests and retried moderation jobs.
            $inserted = DB::table('notifications')->insertOrIgnore([
                'id' => (string) Str::uuid(),
                'type' => $type,
                'notifiable_type' => User::class,
                'notifiable_id' => $recipientId,
                'event_key' => $eventKey,
                'data' => json_encode(['message' => $message, 'url' => $url], JSON_THROW_ON_ERROR),
                'read_at' => null,
                'in_app' => $inApp,
                'email_due_at' => $due,
                'email_status' => $due ? 'pending' : null,
                'created_at' => now(),
                'updated_at' => now(),
            ]);
            if ($inserted > 0 && $inApp) {
                BroadcastNotificationUpdate::dispatch($recipientId)->onQueue('default');
            }
        } catch (Throwable $exception) {
            // A notification transport or migration issue must never invalidate a completed social action.
            Log::warning('Member notification could not be persisted.', ['exception_type' => $exception::class]);
        }
    }
}
