<?php

namespace App\Domain\Community\Queries;

use App\Models\User;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/** Commenter cards, reactions and replies for the reviews shown on a course page, loaded in one pass. */
final class ReviewThreads
{
    /** @param array<int,mixed> $cards @param array<int,mixed>|null $reactions @param array<int,list<mixed>> $replies */
    private function __construct(private array $cards, private ?array $reactions, private array $replies, private bool $canReply) {}

    /** @param iterable<object{id:int,user_id:int}> $reviews */
    public static function load(iterable $reviews, ?User $viewer): self
    {
        $reviews = collect($reviews);
        $canReply = Schema::hasTable('course_review_replies');
        $rows = $canReply
            ? DB::table('course_review_replies as reply')->join('users', 'users.id', '=', 'reply.user_id')
                ->whereIn('reply.review_id', $reviews->pluck('id'))->orderBy('reply.id')->limit(300)
                ->get(['reply.id', 'reply.review_id', 'reply.user_id', 'reply.body', 'reply.created_at', 'users.name'])
            : collect();
        $cards = CommenterCards::for($reviews->pluck('user_id')->merge($rows->pluck('user_id'))->all(), $viewer);
        $replyReactions = ContentReactions::summaries('review-reply', $rows->pluck('id')->all(), $viewer?->id);
        $replies = [];
        foreach ($rows as $row) {
            $replies[$row->review_id][] = [
                'id' => (int) $row->id, 'body' => $row->body, 'own' => (int) $row->user_id === $viewer?->id,
                // Replies are written to be read, so the writer's name is shown as in lesson discussions.
                'name' => $row->name, 'avatar_path' => $cards[$row->user_id]['avatar_path'] ?? null,
                'createdAt' => \Illuminate\Support\Carbon::parse($row->created_at)->toDateString(),
                'reactions' => $replyReactions[$row->id] ?? null,
            ];
        }

        return new self($cards, ContentReactions::summaries('review', $reviews->pluck('id')->all(), $viewer?->id), $replies, $canReply);
    }

    /** @return array<string,mixed> */
    public function of(int $reviewId, int $userId): array
    {
        return [
            'name' => $this->cards[$userId]['name'] ?? null,
            'avatar_path' => $this->cards[$userId]['avatar_path'] ?? null,
            'reactions' => $this->reactions[$reviewId] ?? null,
            'replies' => $this->canReply ? ($this->replies[$reviewId] ?? []) : null,
        ];
    }
}
