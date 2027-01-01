<?php

namespace App\Domain\Community\Queries;

use App\Models\Comment;
use App\Models\MasterDataOption;
use App\Models\Post;
use Illuminate\Support\Facades\DB;

/** Design vocabulary. Rows in Master Data override the initial topic choices, including disabled choices. */
final class GrowthConversations
{
    public const FORMATS = ['General Post', 'Question', 'Experience', 'Discussion', 'Achievement', 'Resource'];

    public const LEGACY = ['Questions', 'I learned', 'From my project', 'Ask the community', 'Poll'];

    public const TOPICS = [
        'Project & Program Management',
        'Business Analysis & Requirements',
        'Product Management',
        'Agile & Scrum',
        'Leadership & People Management',
        'Workplace Challenges',
        'Career & Professional Development',
        'Communication & Stakeholder Management',
        'Technology, AI & Innovation',
        'Business & Entrepreneurship',
        'Certifications & Professional Exams',
        'Learning & Knowledge Sharing',
        'Job Opportunities & Career Advice',
        'Productivity & Personal Development',
        'Industry Trends & Insights',
        'Ethics & Professional Practices',
        'General Discussion',
        'Other',
    ];

    public const CATEGORY = 'community_growth_topic';

    public static function topics(): array
    {
        $options = MasterDataOption::query()->where('category', self::CATEGORY)->orderBy('sort_order')->orderBy('id')->get(['label', 'is_active']);

        return $options->isEmpty() ? self::TOPICS : $options->where('is_active', true)->pluck('label')->unique()->values()->all();
    }

    /** Published posts per topic that this viewer can open, plus the total under "All". */
    public static function topicCounts(?int $viewerId): array
    {
        $rows = Post::query()->forFeed('all', $viewerId)->whereNotNull('posts.published_at')->toBase()
            // PostgreSQL cannot group a json column directly.
            ->selectRaw('cast(posts.tags as text) as tags, count(*) as n')->groupByRaw('cast(posts.tags as text)')->get();
        $counts = ['All' => (int) $rows->sum('n')];
        foreach ($rows as $row) {
            foreach (array_unique(array_filter((array) json_decode((string) $row->tags, true), 'is_string')) as $topic) {
                $counts[$topic] = ($counts[$topic] ?? 0) + (int) $row->n;
            }
        }

        return $counts;
    }

    /**
     * The post being talked about now: most comments in the last 7 days, else the latest commented one.
     * It does not follow the page's filters, and it is null when nothing has a comment yet.
     */
    public static function postInFocus(?int $viewerId): ?array
    {
        $posts = Post::query()->forFeed('all', $viewerId)->whereNotNull('posts.published_at')
            ->where('posts.visibility', '!=', Post::ONLY_ME)->select('posts.id');
        $talk = Comment::query()->visible()->notReportedBy($viewerId)->whereIn('comments.post_id', $posts)
            ->groupBy('comments.post_id')
            ->selectRaw('comments.post_id, count(*) as total, sum(case when comments.created_at >= ? then 1 else 0 end) as recent, max(comments.created_at) as last_at', [now()->subDays(7)])
            ->orderByDesc('recent')->orderByDesc('last_at')->orderByDesc('comments.post_id')
            ->toBase()->first();
        if (! $talk) {
            return null;
        }
        $post = Post::query()->findOrFail($talk->post_id, ['id', 'title', 'body']);

        return ['id' => $post->id, 'title' => $post->title, 'body' => $post->body, 'comments_count' => (int) $talk->total];
    }

    /** Return only aggregate counts for already-authorized comments. */
    public static function reactionCounts(array $ids): array
    {
        if (! $ids) {
            return [];
        }
        $rows = DB::table('comment_likes')->whereIn('comment_id', $ids)->whereIn('type', ['like', 'clap'])
            ->groupBy('comment_id', 'type')->selectRaw('comment_id,type,count(*) as n')->get();
        $counts = [];
        foreach ($rows as $r) {
            $counts[$r->comment_id][$r->type] = (int) $r->n;
        }

        return $counts;
    }

    /** Historical posts keep their stored classification and continue to appear in the matching view. */
    public static function formatsFor(string $type): array
    {
        return match ($type) {
            'Question', 'Questions' => ['Question', 'Questions', 'Ask the community'],
            'Experience' => ['Experience', 'From my project', 'I learned'],
            default => [$type],
        };
    }
}
