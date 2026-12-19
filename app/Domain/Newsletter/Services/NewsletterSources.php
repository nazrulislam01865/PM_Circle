<?php

namespace App\Domain\Newsletter\Services;

use App\Domain\Careers\Services\CareerTrendResearch;
use Carbon\CarbonImmutable;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;
use Throwable;

/** Administrator-approved feeds and the headlines collected from them. */
final class NewsletterSources
{
    public const MAX_FEEDS = 20;

    public function __construct(private readonly NewsletterHttp $http) {}

    /** The feed must answer once before it is stored, so a dead feed is reported immediately. */
    public function addFeed(string $label, string $url, int $actor): int
    {
        $canonical = CareerTrendResearch::canonicalUrl($url);
        if ($canonical === null) {
            throw ValidationException::withMessages(['url' => 'Enter a public HTTPS feed address without a login or port.']);
        }
        if (DB::table('newsletter_feeds')->count() >= self::MAX_FEEDS) {
            throw ValidationException::withMessages(['url' => 'Remove a feed before adding another. The limit is '.self::MAX_FEEDS.'.']);
        }
        $hash = hash('sha256', $canonical);
        if (DB::table('newsletter_feeds')->where('url_hash', $hash)->exists()) {
            throw ValidationException::withMessages(['url' => 'This feed is already in the list.']);
        }
        try {
            $rows = $this->http->feed($canonical, 8);
        } catch (Throwable) {
            throw ValidationException::withMessages(['url' => 'This address did not return a readable RSS or Atom feed.']);
        }
        $id = DB::table('newsletter_feeds')->insertGetId(['label' => $label, 'url' => $canonical, 'url_hash' => $hash, 'last_checked_at' => now(), 'created_by' => $actor, 'created_at' => now(), 'updated_at' => now()]);
        $this->store($id, $rows);

        return $id;
    }

    /** Refresh every feed. One failing feed never stops the others. */
    public function collect(): array
    {
        $stats = ['feeds' => 0, 'failed' => 0, 'added' => 0];
        $started = microtime(true);
        foreach (DB::table('newsletter_feeds')->orderByRaw('last_checked_at is not null')->orderBy('last_checked_at')->get() as $feed) {
            // Keep the whole job inside its timeout; the stalest feeds go first next time.
            if (microtime(true) - $started > 30) {
                break;
            }
            $stats['feeds']++;
            $error = null;
            try {
                $stats['added'] += $this->store((int) $feed->id, $this->http->feed($feed->url, 8));
            } catch (Throwable) {
                $stats['failed']++;
                $error = 'The feed could not be read.';
            }
            DB::table('newsletter_feeds')->where('id', $feed->id)->update(['last_checked_at' => now(), 'last_error' => $error, 'updated_at' => now()]);
        }

        return $stats;
    }

    private function store(int $feed, array $rows): int
    {
        $insert = array_map(static function (array $row) use ($feed): array {
            [$title, $snippet] = array_pad(explode("\n", $row['excerpt'], 2), 2, '');

            return ['feed_id' => $feed, 'canonical_url' => $row['url'], 'url_hash' => hash('sha256', $row['url']),
                'domain' => preg_replace('/^www\./', '', $row['publisher']), 'title' => $title, 'snippet' => mb_substr($snippet, 0, 600),
                'published_at' => $row['date'], 'created_at' => now(), 'updated_at' => now()];
        }, $rows);

        return $insert ? DB::table('newsletter_sources')->insertOrIgnore($insert) : 0;
    }

    /**
     * Free screening: freshness, reuse, exclusions, domain cap and word overlap.
     *
     * @return array{candidates: Collection, checked: int, skipped: array<string, int>, examples: list<array>}
     */
    public function candidates(array $settings, Collection $memory, int $limit = 12): array
    {
        // Feeds report calendar dates, so the window is measured in whole UTC days.
        $since = CarbonImmutable::now('UTC')->subHours($settings['freshness_hours'])->startOfDay();
        $rows = DB::table('newsletter_sources')->whereNull('rejected_reason')->where('published_at', '>=', $since->toDateTimeString())
            ->orderByDesc('published_at')->orderByDesc('id')->limit(200)->get();
        $domains = DB::table('newsletter_sources')->where('used_at', '>=', now()->subWeek())->selectRaw('domain, count(*) as total')->groupBy('domain')->pluck('total', 'domain')->all();

        return self::screen($rows, $settings, $memory, $domains, $limit);
    }

    /** The free rules on their own, so that a simulation applies exactly what a real run applies. */
    public static function screen(Collection $rows, array $settings, Collection $memory, array $domains, int $limit = 12): array
    {
        $usedUrls = NewsletterDedupe::usedUrls($memory);
        $entities = $memory->pluck('entity_slug')->flip();
        $skipped = ['used_url' => 0, 'repeated_topic' => 0, 'excluded' => 0, 'domain_cap' => 0];
        $examples = [];
        $accepted = collect();
        foreach ($rows as $row) {
            $nearest = NewsletterDedupe::nearest($row->title, $memory);
            $covered = $entities->has(NewsletterDedupe::entity($row->title)) || $nearest['score'] >= $settings['similarity'];
            $reason = match (true) {
                $row->used_at !== null || isset($usedUrls[$row->canonical_url]) => 'used_url',
                NewsletterDedupe::excluded($row->title.' '.$row->snippet, $settings) !== null => 'excluded',
                ($domains[$row->domain] ?? 0) >= $settings['domain_cap'] => 'domain_cap',
                // With the breaking exception on, the scan model decides whether a covered topic has real news.
                $covered && ! $settings['breaking'] => 'repeated_topic',
                default => null,
            };
            if ($reason !== null) {
                $skipped[$reason]++;
                if (count($examples) < 5) {
                    $examples[] = ['title' => $row->title, 'reason' => $reason, 'score' => $nearest['score']];
                }

                continue;
            }
            if ($accepted->count() < $limit) {
                $accepted->push((object) [...(array) $row, 'covered' => $covered]);
            }
        }

        return ['candidates' => $accepted, 'checked' => $rows->count(), 'skipped' => $skipped, 'examples' => $examples];
    }

    public function reject(int $id, string $reason): void
    {
        DB::table('newsletter_sources')->where('id', $id)->update(['rejected_reason' => $reason, 'updated_at' => now()]);
    }

    public function live(string $url): bool
    {
        return $this->http->live($url);
    }
}
