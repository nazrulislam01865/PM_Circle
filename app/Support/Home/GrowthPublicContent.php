<?php

namespace App\Support\Home;

use App\Http\Controllers\Admin\NewsletterController as Studio;
use App\Models\Post;
use App\Models\Scenario;
use App\Support\Admin\PageVisibility;
use Closure;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Query\Builder as QueryBuilder;
use Illuminate\Support\Facades\DB;

final class GrowthPublicContent
{
    public static function challenges(): Builder
    {
        return Scenario::query()->whereIn('status', ['published', 'closed'])
            ->whereNotNull('published_at')->where('published_at', '<=', now());
    }

    public static function newsroom(): QueryBuilder
    {
        return DB::table('newsletter_issues')->where('status', 'published')
            ->whereNotNull('published_at')->where('published_at', '<=', now());
    }

    public static function conversations(?int $viewerId = null): Builder
    {
        return Post::query()->notHiddenBy($viewerId)->where('posts.status', 'published')
            ->where('posts.visibility', 'public')->whereNotNull('posts.published_at')
            ->where('posts.published_at', '<=', now());
    }

    public static function homepage(array $rules, array $presentation, ?int $viewerId = null): array
    {
        $allowed = static fn (string $path): bool => PageVisibility::blocked($rules, $path) === null;
        $challenge = $presentation['scenario']['enabled'] && $allowed('/daily-challenge');
        $articles = $presentation['trends']['enabled'] && config('newsletter.enabled') && $allowed('/newsroom');
        $community = $presentation['community']['enabled'] && $allowed('/community');
        return [
            'challengeEnabled' => $challenge,
            'newsEnabled' => $articles,
            'communityEnabled' => $community,
            ...($challenge ? self::optional(static function () use ($allowed): array {
                $query = self::challenges();
                $today = (clone $query)->where('status', 'published')
                    ->where(fn (Builder $row) => $row->where('daily_slot', now('Asia/Dhaka')->toDateString())
                        ->orWhere(fn (Builder $manual) => $manual->whereNull('daily_slot')->whereDate('published_at', now()->toDateString())))
                    ->where(fn (Builder $row) => $row->whereNull('expires_at')->orWhere('expires_at', '>', now()))
                    ->latest('published_at')->latest('id')->first(['slug', 'title', 'summary', 'minutes', 'published_at']);
                return ['challengeCount' => $query->count(), 'today' => $today && $allowed('/scenarios/'.$today->slug) ? $today->toArray() : null];
            }) : []),
            ...($articles ? self::optional(static function () use ($allowed, $viewerId): array {
                $query = self::newsroom();
                $read = clone $query;
                if ($viewerId !== null) $read->select('newsletter_issues.*')->selectSub(
                    DB::table('newsletter_bookmarks')->selectRaw('COUNT(*)')->whereColumn('article_id', 'newsletter_issues.id')->where('user_id', $viewerId), 'viewer_saved'
                );
                $stories = $read->orderByDesc('published_at')->orderByDesc('id')->limit(4)->get()
                    ->filter(fn (object $issue) => $allowed('/newsroom/'.$issue->slug))
                    ->map(fn (object $issue) => [
                        'slug' => $issue->slug, 'title' => $issue->title, 'summary' => $issue->summary,
                        'category' => $issue->category, 'type' => $issue->editorial_type ?? null,
                        'geography' => $issue->geography ?? null, 'published_at' => $issue->published_at,
                        'cover' => Studio::coverUrl($issue, '/newsroom/'.$issue->slug.'/cover'),
                        'saved' => (bool) ($issue->viewer_saved ?? false),
                        'minutes' => \App\Domain\Trends\TrendReports::readingMinutes($issue->body_markdown),
                    ])->values()->all();
                return ['newsCount' => $query->count(), 'stories' => $stories];
            }) : []),
            ...($community ? self::optional(fn (): array => ['communityCount' => self::conversations($viewerId)->count()]) : []),
        ];
    }

    private static function optional(Closure $read): array
    {
        // Optional public previews do not take down the shared home if one table is temporarily unavailable.
        try {
            return $read();
        } catch (\Illuminate\Database\QueryException $error) {
            report($error);
            return [];
        }
    }
}
