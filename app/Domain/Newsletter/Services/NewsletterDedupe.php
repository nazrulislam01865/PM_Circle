<?php

namespace App\Domain\Newsletter\Services;

use Carbon\CarbonImmutable;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

/** Free, deterministic checks that run before any paid model call. */
final class NewsletterDedupe
{
    private const STOP_WORDS = ['the', 'and', 'for', 'with', 'from', 'into', 'how', 'why', 'what', 'are', 'its', 'their', 'your', 'this', 'that', 'will', 'has', 'have', 'new', 'says', 'using', 'about', 'after', 'over', 'can', 'not', 'our', 'was', 'but'];

    /** Distinctive words for the shipped categories; custom categories match on their own words. */
    private const EXCLUDED_WORDS = [
        'pornography / adult' => ['porn', 'pornography', 'pornographic', 'xxx', 'escort', 'erotic', 'onlyfans'],
        'religious / sectarian' => ['sectarian', 'sectarianism', 'blasphemy', 'communal violence', 'religious violence', 'holy war'],
        'gambling & betting' => ['gambling', 'betting', 'casino', 'casinos', 'sportsbook', 'bookmaker', 'bookmakers', 'lottery', 'poker'],
        'hate speech' => ['hate speech', 'racist', 'racism', 'xenophobic', 'white supremacist', 'ethnic slur'],
        'unverified rumors' => ['rumor', 'rumors', 'rumour', 'rumours', 'rumored', 'rumoured', 'unconfirmed', 'allegedly', 'leaked'],
    ];

    /** Issues still inside the cooldown. Pending drafts count, so two runs cannot prepare the same story. */
    public function memory(array $settings, string $mode, ?int $except = null): Collection
    {
        return DB::table('newsletter_issues')->whereIn('status', ['pending_review', 'approved', 'published'])
            ->when(! $settings['share_memory'], fn ($query) => $query->where('mode', $mode))
            ->when($except, fn ($query) => $query->where('id', '!=', $except))
            ->whereRaw('COALESCE(published_at, created_at) >= ?', [CarbonImmutable::now()->subDays($settings['cooldown_days'])->toDateTimeString()])
            ->orderByDesc('id')->limit(200)->get(['id', 'title', 'entity_slug', 'category', 'sources']);
    }

    /** URLs already cited by a remembered issue. */
    public static function usedUrls(Collection $memory): array
    {
        return $memory->flatMap(fn ($issue) => array_column(json_decode($issue->sources, true) ?: [], 'url'))->unique()->flip()->all();
    }

    public static function entity(string $text): string
    {
        return Str::limit(Str::slug(implode(' ', self::words($text))), 150, '') ?: 'topic';
    }

    /** 0 to 100 word overlap against the shorter text. */
    public static function overlap(string $left, string $right): int
    {
        $a = array_unique(self::words($left));
        $b = array_unique(self::words($right));
        // Two or three shared words in a very short title are not evidence of a repeat.
        if (min(count($a), count($b)) < 3) {
            return $a && $a == $b ? 100 : 0;
        }

        return (int) round(100 * count(array_intersect($a, $b)) / min(count($a), count($b)));
    }

    /** The strongest match in memory for a headline. */
    public static function nearest(string $title, Collection $memory): array
    {
        $best = ['score' => 0, 'title' => null];
        foreach ($memory as $issue) {
            $score = self::overlap($title, $issue->title);
            if ($score > $best['score']) {
                $best = ['score' => $score, 'title' => $issue->title];
            }
        }

        return $best;
    }

    /** The active exclusion category a text touches, if any. */
    public static function excluded(string $text, array $settings): ?string
    {
        foreach (NewsletterSettings::active($settings, 'exclusions') as $name) {
            $terms = self::EXCLUDED_WORDS[mb_strtolower($name)] ?? array_filter(array_map('trim', preg_split('~[/,&]+~', $name) ?: []), static fn ($term) => mb_strlen($term) > 2);
            foreach ($terms as $term) {
                if (preg_match('/(?<![\p{L}\p{N}])'.preg_quote($term, '/').'(?![\p{L}\p{N}])/iu', $text)) {
                    return $name;
                }
            }
        }

        return null;
    }

    private static function words(string $text): array
    {
        $words = preg_split('/[^\p{L}\p{N}]+/u', mb_strtolower($text), -1, PREG_SPLIT_NO_EMPTY) ?: [];

        return array_values(array_filter($words, static fn ($word) => mb_strlen($word) > 1 && ! in_array($word, self::STOP_WORDS, true)));
    }
}
