<?php

namespace App\Domain\Careers\Services;

use App\Domain\AI\Support\AiFailure;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Crypt;
use App\Domain\AI\Providers\OpenAiTrendResearchProvider;
use Illuminate\Support\Carbon;

/** Validate native AI search evidence. No arbitrary URL fetches or raw provider payload logging. */
final class CareerTrendResearch
{
    public static function configured(): bool
    {
        try { app(OpenAiTrendResearchProvider::class)->connection(app(CareerTrendSettings::class)->get()); return true; }
        catch (AiFailure) { return false; }
    }

    public static function domains(?string $value): array
    {
        return array_values(array_unique(array_filter(array_map(fn ($v) => strtolower(trim($v)), preg_split('/[,\s]+/', $value ?? '') ?: []), fn ($v) => (bool) preg_match('/^(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,63}$/D', $v))));
    }

    /** URL identity ignores only fragments and known marketing parameters, not arbitrary query values. */
    public static function canonicalUrl(mixed $url): ?string
    {
        if (! is_string($url) || strlen($url) > 500 || ! filter_var($url, FILTER_VALIDATE_URL)) return null;
        $parts = parse_url($url);
        $host = strtolower($parts['host'] ?? '');
        if (strtolower($parts['scheme'] ?? '') !== 'https' || isset($parts['user']) || isset($parts['pass']) || isset($parts['port']) || ! self::domains($host)) return null;
        $query = array_filter(explode('&', $parts['query'] ?? ''), static function ($pair) {
            $key = strtolower(urldecode(explode('=', $pair, 2)[0]));
            return $pair !== '' && ! str_starts_with($key, 'utm_') && ! in_array($key, ['fbclid', 'gclid'], true);
        });
        // Preserve order and repeated parameters: servers may assign them meaning.
        $canonical = 'https://'.$host.($parts['path'] ?? '/').($query ? '?'.implode('&', $query) : '');
        return strlen($canonical) <= 500 ? $canonical : null;
    }

    public static function candidate(array $row, array $settings, ?string &$rejection = null): ?array
    {
        $canonical = self::canonicalUrl($row['url'] ?? null);
        if ($canonical === null) { $rejection = 'invalid_url'; return null; }
        $host = strtolower(parse_url($canonical, PHP_URL_HOST));
        $age = $row['page_age'] ?? '';
        if (! is_string($age) || ! preg_match('/^\d{4}-\d{2}-\d{2}(?:T.*)?$/D', $age)
            || ! checkdate((int)substr($age,5,2),(int)substr($age,8,2),(int)substr($age,0,4))) { $rejection = 'missing_date'; return null; }
        // Publication dates are source-reported calendar dates, not human-verified timestamps.
        $date = Carbon::createFromFormat('!Y-m-d', substr($age, 0, 10), 'UTC');
        $today = self::today($settings);
        if ($date->format('Y-m-d') < self::earliestDate($settings) || $date->gt($today)) { $rejection = 'outside_date_window'; return null; }
        $clean = static fn ($value) => is_string($value) ? trim(preg_replace('/\s+/u', ' ', strip_tags(html_entity_decode($value, ENT_QUOTES | ENT_HTML5, 'UTF-8'))) ?? '') : '';
        $description = $clean($row['description'] ?? '');
        $title = $clean($row['title'] ?? '');
        if ($description === '' || $title === '' || mb_strlen($title) > 300) { $rejection = 'missing_summary'; return null; }
        return ['url'=>$canonical, 'publisher'=>$host, 'date'=>$date, 'excerpt'=>mb_substr($title."\n".$description, 0, 2200)];
    }

    /** Prefer publisher diversity without making a hidden publisher quota an admission rule. */
    public static function prioritize(array $candidates): array
    {
        $first = []; $remaining = [];
        foreach ($candidates as $candidate) {
            if (isset($first[$candidate['publisher']])) $remaining[] = $candidate;
            else $first[$candidate['publisher']] = $candidate;
        }
        return [...array_values($first), ...$remaining];
    }

    public function discover(array $settings, ?string $brief, int $draft, bool $enrich = false, array $excludedEvidenceUrls = [], array $decision = []): array
    {
        // Resolve execution limits and the current assigned AI connection on every attempt.
        $current = app(CareerTrendSettings::class)->get();
        $settings = array_replace($settings, array_intersect_key($current, array_flip(['ai_provider','research_max_tool_calls','research_daily_limit'])));
        $minimum = (int) $settings['minimum_sources'];
        $max = max($minimum, (int) $settings['max_sources']);
        $previous = json_decode(DB::table('ai_editorial_drafts')->where('id',$draft)->value('source_refs_json') ?? '[]', true) ?: [];
        $ids = [];
        $known = [];
        $excludedEvidence = array_fill_keys(array_filter(array_map([self::class, 'canonicalUrl'], $excludedEvidenceUrls)), true);
        $baseline = array_fill_keys(array_filter(array_map([self::class, 'canonicalUrl'], $decision['previous_urls'] ?? [])), true);
        $requiresNew = in_array($decision['kind'] ?? null, ['needs_review', 'no_publish'], true);
        $hasNew = static fn (array $known): bool => ! $requiresNew || (bool) array_diff_key($known, $baseline);
        // Leave capacity for actual corroboration even when the rejected article used the maximum.
        $carryLimit = $requiresNew ? max(0, $max - 1) : $max;
        // Reuse only evidence already found for this draft, under its saved policy.
        $stored = $previous ? DB::table('trend_sources')->whereIn('id', $previous)->whereIn('rights_status', ['verified','research'])->get(['id','canonical_url','published_at','research_page_date','rights_status']) : [];
        foreach ($stored as $source) {
            if (count($ids) >= $max) break;
            $url = self::canonicalUrl($source->canonical_url);
            if ($url === null || isset($excludedEvidence[$url]) || ! self::eligibleStoredSource($source, $settings)) continue;
            if (isset($known[$url])) continue;
            if ($requiresNew && isset($baseline[$url]) && count(array_intersect_key($known, $baseline)) >= $carryLimit) continue;
            $known[$url] = true;
            $ids[] = (int)$source->id;
            if (count($ids) >= $max) break;
        }
        $feedLimit = min(2, $max - 1);
        if (! empty($settings['rss_enabled']) && count($ids) < $feedLimit) {
            foreach (app(CareerTrendSourceSelector::class)->feedEvidence($settings, $feedLimit) as $item) {
                if (isset($known[$item['url']]) || isset($excludedEvidence[$item['url']]) || ($requiresNew && isset($baseline[$item['url']]))) continue;
                $ids[] = $item['id']; $known[$item['url']] = true;
                if (count($ids) >= $feedLimit) break;
            }
        }
        $carried = count($ids);
        $stats = ['minimum'=>$minimum,'lookback_days'=>(int)$settings['lookback_days'],'eligible'=>$carried,'carried'=>$carried,'search_calls'=>0];
        $supplement = function (array &$stats) use ($settings, $minimum, $max, &$ids, &$known, $excludedEvidence, $baseline, $requiresNew, $hasNew): void {
            // For a one-source policy, offer the writer independently eligible corroboration
            // when already available. This is a preference, never an increased minimum.
            $target = min($max, max($minimum, 2));
            if (count($ids) >= $target && $hasNew($known)) return;
            $stats['stored_added'] = 0;
            foreach (app(CareerTrendSourceSelector::class)->relatedEvidence($settings, 24) as $item) {
                if (count($ids) >= $max) break;
                $url = self::canonicalUrl($item['url']);
                if ($url === null || isset($known[$url]) || isset($excludedEvidence[$url]) || ($requiresNew && isset($baseline[$url]))) continue;
                $ids[] = $item['id']; $known[$url] = true; $stats['stored_added']++;
                if (count($ids) >= $target && $hasNew($known)) break;
            }
        };
        $finish = function (array $stats) use ($draft, &$ids, &$known, $requiresNew, $hasNew, $baseline): array {
            $stats['eligible'] = count($ids);
            if ($requiresNew) $stats['new_evidence'] = count(array_diff_key($known, $baseline));
            $this->saveProgress($draft, $ids, $stats);
            // An editorial evidence decision cannot replay the same paid writing call.
            if (! $hasNew($known)) throw new AiFailure('INSUFFICIENT_SOURCES', 422, details: $stats);
            return $ids;
        };
        if (empty($settings['automatic_research']) || $settings['ai_provider'] !== 'openai') {
            $stats['evidence_mode'] = 'stored';
            $supplement($stats);
            return $finish($stats);
        }
        if ($previous && $carried >= $minimum && $hasNew($known) && (! $enrich || $carried >= $max || $requiresNew)) {
            $stats['evidence_mode'] = 'reused';
            return $finish($stats);
        }
        try {
            $result = app(OpenAiTrendResearchProvider::class)->search($settings, $brief, $draft, array_keys($known), array_keys($excludedEvidence), $decision);
        } catch (AiFailure $failure) {
            $stats = array_replace($failure->details, ['minimum'=>$minimum,'lookback_days'=>(int)$settings['lookback_days'],'eligible'=>$carried,'carried'=>$carried]);
            // When research_failure_action is 'skip', proceed with available evidence on recoverable failures.
            $recoverableFailures = ['INSUFFICIENT_SOURCES','TREND_SEARCH_INVALID_OUTPUT','TREND_SEARCH_INCOMPLETE','TREND_SEARCH_NOT_EXECUTED'];
            if (($settings['research_failure_action'] ?? '') === 'skip') {
                $recoverableFailures = [...$recoverableFailures, 'TREND_SEARCH_RATE_LIMITED', 'TREND_SEARCH_UNAVAILABLE'];
            }
            if (in_array($failure->safeCode, $recoverableFailures, true)) {
                $supplement($stats);
                if (count($ids) >= $minimum && $hasNew($known)) {
                    $stats['evidence_mode'] = 'stored_or_carried';
                    return $finish($stats);
                }
                $stats['eligible'] = count($ids);
            }
            $this->saveProgress($draft, $ids, $stats);
            throw new AiFailure($failure->safeCode, $failure->httpStatus, $failure->retrySafe, $failure->usage, $stats);
        }
        $stats = $result['diagnostics'];
        $stats['minimum'] = (int) $settings['minimum_sources'];
        $stats['lookback_days'] = (int) $settings['lookback_days'];
        $candidates = [];
        foreach ($result['rows'] as $row) {
            $reason = null;
            if (! ($item = self::candidate($row, $settings, $reason))) {
                $stats[$reason] = ($stats[$reason] ?? 0) + 1;
                continue;
            }
            if (isset($excludedEvidence[$item['url']]) || ($requiresNew && isset($baseline[$item['url']]) && ! isset($known[$item['url']]))) {
                $stats['previously_unsuitable'] = ($stats['previously_unsuitable'] ?? 0) + 1;
                continue;
            }
            if (isset($candidates[$item['url']])) {
                $stats['duplicates'] = ($stats['duplicates'] ?? 0) + 1;
                continue;
            }
            $candidates[$item['url']] = $item;
        }
        $stats['carried'] = $carried;
        $cooldownPublishers = [];
        if (! empty($settings['publisher_cooldown']) && (int) $settings['publisher_cooldown'] > 0) {
            $cooldownPublishers = array_flip(DB::table('trend_articles')
                ->join('trend_article_sources', 'trend_articles.id', '=', 'trend_article_sources.article_id')
                ->join('trend_sources', 'trend_sources.id', '=', 'trend_article_sources.source_id')
                ->where('trend_articles.published_at', '>=', now()->subDays((int) $settings['publisher_cooldown']))
                ->distinct()->pluck('trend_sources.publisher')->all());
        }
        foreach (self::prioritize($candidates) as $item) {
            if (count($ids) >= $max) break;
            if (isset($known[$item['url']])) { $stats['duplicates'] = ($stats['duplicates'] ?? 0) + 1; continue; }
            if ($cooldownPublishers && isset($cooldownPublishers[$item['publisher']])) { $stats['publisher_cooldown'] = ($stats['publisher_cooldown'] ?? 0) + 1; continue; }
            DB::table('trend_sources')->insertOrIgnore([
                'canonical_url'=>$item['url'], 'publisher'=>$item['publisher'], 'published_at'=>$item['date'],
                'research_page_date'=>$item['date'], 'content_hash'=>hash('sha256',$item['excerpt']),
                'rights_status'=>'research', 'verified_by'=>null, 'excerpt_encrypted'=>Crypt::encryptString($item['excerpt']), 'created_at'=>now(), 'updated_at'=>now(),
            ]);
            $existing = DB::table('trend_sources')->where('canonical_url',$item['url'])->first(['id','rights_status','published_at','research_page_date']);
            // Backfill a previously index-only research date only after fresh retrieval under the publication-date prompt.
            // Keep human-verified evidence and already-dated research immutable.
            if ($existing && $existing->rights_status === 'research' && ! $existing->published_at) {
                DB::table('trend_sources')->where('id', $existing->id)->where('rights_status', 'research')->whereNull('published_at')->update([
                    'published_at' => $item['date'], 'research_page_date' => $item['date'], 'content_hash' => hash('sha256', $item['excerpt']),
                    'excerpt_encrypted' => Crypt::encryptString($item['excerpt']), 'updated_at' => now(),
                ]);
                $existing->published_at = $existing->research_page_date = $item['date'];
            }
            if ($existing && in_array($existing->rights_status,['verified','research'],true) && self::freshStoredSource($existing, $settings)) {
                $ids[] = (int)$existing->id;
                $known[$item['url']] = true;
            }
            else $stats['stored_source_unavailable'] = ($stats['stored_source_unavailable'] ?? 0) + 1;
        }
        $stats['evidence_mode'] = 'live';
        $supplement($stats);
        return $finish($stats);
    }

    public static function eligibleStoredSource(object $source, array $settings): bool
    {
        $url = self::canonicalUrl($source->canonical_url ?? null);
        if ($url === null) return false;
        return self::freshStoredSource($source, $settings);
    }

    private static function freshStoredSource(object $source, array $settings): bool
    {
        $stamp = $source->published_at; // A newly retrieved, source-reported publication date or an editor-verified date.
        if (! $stamp) return false;
        $date = Carbon::parse($stamp, 'UTC');
        $today = self::today($settings);
        return $date->format('Y-m-d') >= self::earliestDate($settings)
            && $date->lte($source->rights_status === 'research' ? $today : now('UTC'));
    }

    public static function earliestDate(array $settings): string
    {
        return CareerTrendArticleTemplate::earliestDate($settings, \DateTimeImmutable::createFromInterface(now($settings['timezone'] ?? 'UTC')));
    }

    private static function today(array $settings): Carbon
    {
        return Carbon::createFromFormat('!Y-m-d', now($settings['timezone'] ?? 'UTC')->toDateString(), 'UTC');
    }

    private function saveProgress(int $draft, array $ids, array $stats): void
    {
        DB::table('ai_editorial_drafts')->where('id',$draft)->where('feature','trend_draft')->where('status','researching')->whereNull('request_id')->update([
            'source_refs_json'=>json_encode($ids, JSON_THROW_ON_ERROR), 'trend_research_diagnostics'=>json_encode($stats, JSON_THROW_ON_ERROR), 'updated_at'=>now(),
        ]);
    }
}
