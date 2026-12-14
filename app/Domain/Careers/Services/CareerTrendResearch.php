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

    private static function matches(string $host, array $domains): bool
    {
        foreach ($domains as $domain) if ($host === $domain || str_ends_with($host, '.'.$domain)) return true;
        return false;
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
        $allowed = self::domains($settings['preferred_domains'] ?? '');
        if (($allowed && ! self::matches($host, $allowed)) || self::matches($host, self::domains($settings['excluded_domains'] ?? ''))) {
            $rejection = 'domain_filtered'; return null;
        }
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

    public function discover(array $settings, ?string $brief, int $draft, bool $enrich = false, array $excludedEvidenceUrls = []): array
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
        // Reuse only evidence already found for this draft, under its saved policy.
        $stored = $previous ? DB::table('trend_sources')->whereIn('id', $previous)->whereIn('rights_status', ['verified','research'])->get(['id','canonical_url','published_at','research_page_date','rights_status']) : [];
        foreach ($stored as $source) {
            $url = self::canonicalUrl($source->canonical_url);
            if ($url === null || isset($excludedEvidence[$url]) || ! self::eligibleStoredSource($source, $settings)) continue;
            if (isset($known[$url])) continue;
            $known[$url] = true;
            $ids[] = (int)$source->id;
            if (count($ids) >= $max) break;
        }
        if (! empty($settings['rss_enabled']) && count($ids) < $max) {
            foreach (app(CareerTrendSourceSelector::class)->feedEvidence($settings, $max) as $item) {
                if (isset($known[$item['url']]) || isset($excludedEvidence[$item['url']])) continue;
                $ids[] = $item['id']; $known[$item['url']] = true;
                if (count($ids) >= $max) break;
            }
        }
        $carried = count($ids);
        if (empty($settings['automatic_research']) || ($carried >= $minimum && (! $enrich || $carried >= $max))) {
            $this->saveProgress($draft, $ids, ['minimum'=>$minimum,'lookback_days'=>(int)$settings['lookback_days'],'eligible'=>$carried,'carried'=>$carried,'search_calls'=>0]);
            return $ids;
        }
        try {
            $result = app(OpenAiTrendResearchProvider::class)->search($settings, $brief, $draft, array_keys($known), array_keys($excludedEvidence));
        } catch (AiFailure $failure) {
            $stats = array_replace($failure->details, ['minimum'=>$minimum,'lookback_days'=>(int)$settings['lookback_days'],'eligible'=>$carried,'carried'=>$carried]);
            $this->saveProgress($draft, $ids, $stats);
            // Optional enrichment must not discard an already sufficient, policy-compliant set.
            // Do not proceed on a refusal, ambiguous outcome, auth or budget failure.
            if ($enrich && $carried >= $minimum && in_array($failure->safeCode, ['TREND_SEARCH_INVALID_OUTPUT','TREND_SEARCH_INCOMPLETE','TREND_SEARCH_NOT_EXECUTED'], true)) return $ids;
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
            if (isset($excludedEvidence[$item['url']])) {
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
        foreach (self::prioritize($candidates) as $item) {
            if (count($ids) >= $max) break;
            if (isset($known[$item['url']])) { $stats['duplicates'] = ($stats['duplicates'] ?? 0) + 1; continue; }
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
        $stats['eligible'] = count($ids);
        $this->saveProgress($draft, $ids, $stats);
        return $ids;
    }

    public static function eligibleStoredSource(object $source, array $settings): bool
    {
        $url = self::canonicalUrl($source->canonical_url ?? null);
        if ($url === null) return false;
        $host = parse_url($url, PHP_URL_HOST);
        $allowed = self::domains($settings['preferred_domains'] ?? '');
        return (! $allowed || self::matches($host, $allowed))
            && ! self::matches($host, self::domains($settings['excluded_domains'] ?? ''))
            && self::freshStoredSource($source, $settings);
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
