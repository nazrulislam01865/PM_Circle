<?php

namespace App\Domain\Careers\Services;

use Illuminate\Contracts\Encryption\DecryptException;
use Illuminate\Support\Facades\Crypt;
use Illuminate\Support\Facades\DB;

final class CareerTrendSourceSelector
{
    /** Prefer relevant evidence within the existing freshness and verification policy. */
    public function select(array $settings): array
    {
        $keywords = CareerTrendSettings::keywords($settings);
        $limit = max((int)$settings['minimum_sources'], min(8, (int)($settings['max_sources'] ?? 8)));
        $feedKeys = ! empty($settings['rss_enabled']) ? InsightFeedIngestion::keys($settings) : [];
        $query = DB::table('trend_sources')->where(function ($q) use ($feedKeys) {
            $q->where('rights_status', 'verified');
            if ($feedKeys) $q->orWhere(fn ($q) => $q->where('rights_status', 'research')->whereIn('feed_key', $feedKeys));
        })
            ->whereNotNull('published_at')->where('published_at', '<=', now())
            ->when(! CareerTrendArticleTemplate::evergreen($settings), fn ($q) => $q->where('published_at', '>=', now()->subDays((int) $settings['lookback_days'])))
            ->orderByDesc('published_at')->orderByDesc('id');

        if (! $feedKeys && ! $keywords && $settings['article_type'] !== 'News Update') {
            return $query->limit($limit)->pluck('id')->all();
        }

        // One bounded query; no AI request, new provider, or unverified sources.
        $ranked = [];
        foreach ($query->limit(24)->get(['id', 'excerpt_encrypted', 'canonical_url', 'published_at', 'rights_status']) as $index => $source) {
            if (! CareerTrendResearch::eligibleStoredSource($source, $settings)) continue;
            if (! $keywords) { $ranked[] = ['id' => $source->id, 'score' => 0, 'order' => $index]; continue; }
            try {
                // Score the same excerpt window sent to the model.
                $excerpt = mb_substr(Crypt::decryptString($source->excerpt_encrypted), 0, 2200);
            } catch (DecryptException) {
                continue;
            }
            $ranked[] = ['id' => $source->id, 'score' => self::score($excerpt, $keywords), 'order' => $index];
        }
        usort($ranked, static fn (array $a, array $b): int => ($b['score'] <=> $a['score']) ?: ($a['order'] <=> $b['order']));

        // A lexical match is a preference, not proof of relevance. Keep other recent evidence
        // available for synonyms/context and let the model respect the verified-evidence constraint.
        return array_column(array_slice($ranked, 0, $limit), 'id');
    }

    public function feedEvidence(array $settings, int $limit): array
    {
        $keys = InsightFeedIngestion::keys($settings);
        if (! $keys) return [];
        $rows = DB::table('trend_sources')->where('rights_status', 'research')->whereIn('feed_key', $keys)
            ->whereNotNull('published_at')->where('published_at', '>=', CareerTrendResearch::earliestDate($settings))
            ->orderByDesc('published_at')->limit(24)->get(['id','canonical_url','published_at','rights_status','excerpt_encrypted']);
        $ranked = [];
        $keywords = isset($settings['rotation_topic']) ? [$settings['rotation_topic']] : CareerTrendSettings::keywords($settings);
        foreach ($rows as $source) {
            if (! CareerTrendResearch::eligibleStoredSource($source, $settings)) continue;
            try { $score = self::score(Crypt::decryptString($source->excerpt_encrypted), $keywords); }
            catch (DecryptException) { continue; }
            if ($keywords && $score === 0) continue; // Optional feeds must not crowd out relevant live results.
            $ranked[] = ['id'=>(int)$source->id, 'url'=>$source->canonical_url, 'score'=>$score];
        }
        usort($ranked, static fn (array $a, array $b) => $b['score'] <=> $a['score']);
        return array_slice($ranked, 0, $limit);
    }

    public static function score(string $excerpt, array $keywords): int
    {
        $normalize = static fn (string $value): string => trim((string) preg_replace('/[^\p{L}\p{N}\p{M}]+/u', ' ', mb_strtolower($value)));
        $haystack = ' '.$normalize($excerpt).' ';
        $score = 0;
        foreach ($keywords as $keyword) {
            $phrase = $normalize($keyword);
            if ($phrase !== '' && str_contains($haystack, ' '.$phrase.' ')) $score++;
        }

        return $score;
    }
}
