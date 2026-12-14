<?php

namespace App\Domain\Careers\Services;

use DateTimeImmutable;
use Illuminate\Support\Facades\Crypt;
use Illuminate\Support\Facades\DB;
use RuntimeException;

/** Read only explicitly configured public HTTPS RSS/Atom feeds; never crawl arbitrary article URLs. */
final class InsightFeedIngestion
{
    public static function urls(array $settings): array
    {
        $urls = preg_split('/\r\n|\n|\r/', trim((string) ($settings['rss_urls'] ?? '')), -1, PREG_SPLIT_NO_EMPTY) ?: [];
        return array_values(array_unique(array_map('trim', $urls)));
    }

    public static function allowedUrl(string $url, array $settings): bool
    {
        if (str_contains($url, '\\') || CareerTrendResearch::canonicalUrl($url) === null) return false;
        $host = strtolower((string) parse_url($url, PHP_URL_HOST));
        $matches = static fn (string $domain): bool => $host === $domain || str_ends_with($host, '.'.$domain);
        $allowed = CareerTrendResearch::domains($settings['preferred_domains'] ?? '');
        $excluded = CareerTrendResearch::domains($settings['excluded_domains'] ?? '');
        // Direct ingestion requires an explicit allowlist, unlike provider-backed research.
        return count(array_filter($allowed, $matches)) > 0 && count(array_filter($excluded, $matches)) === 0;
    }

    public static function keys(array $settings): array
    {
        return array_values(array_map(static fn (string $url): string => hash('sha256', $url), array_filter(self::urls($settings), static fn (string $url): bool => self::allowedUrl($url, $settings))));
    }

    public function fetch(string $url, array $settings): array
    {
        if (! self::allowedUrl($url, $settings)) throw new RuntimeException('Feed domain is not in the enabled source list.');
        if (! function_exists('curl_init') || ! class_exists(\DOMDocument::class)) throw new RuntimeException('RSS requires the PHP cURL and DOM extensions.');
        $host = strtolower((string) parse_url($url, PHP_URL_HOST));
        $addresses = gethostbynamel($host) ?: [];
        // Validate every returned IPv4 address, then pin one for the TLS request. No redirects or proxies.
        if (! $addresses || array_filter($addresses, static fn ($ip) => ! filter_var($ip, FILTER_VALIDATE_IP, FILTER_FLAG_IPV4 | FILTER_FLAG_GLOBAL_RANGE))) {
            throw new RuntimeException('Feed host does not resolve exclusively to public IPv4 addresses.');
        }
        $body = '';
        $handle = curl_init(CareerTrendResearch::canonicalUrl($url));
        if ($handle === false) throw new RuntimeException('Unable to initialize the feed request.');
        try {
            curl_setopt_array($handle, [
                CURLOPT_RESOLVE => [$host.':443:'.$addresses[0]], CURLOPT_PROXY => '',
                CURLOPT_IPRESOLVE => CURL_IPRESOLVE_V4, CURLOPT_FOLLOWLOCATION => false, CURLOPT_PROTOCOLS => CURLPROTO_HTTPS,
                CURLOPT_SSL_VERIFYPEER => true, CURLOPT_SSL_VERIFYHOST => 2,
                CURLOPT_CONNECTTIMEOUT => 4, CURLOPT_TIMEOUT => 8,
                CURLOPT_USERAGENT => 'PMwaypoint Insights RSS reader',
                CURLOPT_HTTPHEADER => ['Accept: application/rss+xml, application/atom+xml, application/xml, text/xml'],
                CURLOPT_WRITEFUNCTION => static function ($handle, string $chunk) use (&$body): int {
                    if (strlen($body) + strlen($chunk) > 524288) return 0;
                    $body .= $chunk;
                    return strlen($chunk);
                },
            ]);
            if (curl_exec($handle) === false || curl_getinfo($handle, CURLINFO_RESPONSE_CODE) !== 200) throw new RuntimeException('Feed unavailable, oversized, or requires a redirect.');
        } finally {
            curl_close($handle);
        }
        return $this->parse($body, $settings);
    }

    public function parse(string $xml, array $settings): array
    {
        if (strlen($xml) > 524288 || preg_match('/<!\s*(DOCTYPE|ENTITY)/i', $xml)) throw new RuntimeException('Invalid or unsafe feed XML.');
        $document = new \DOMDocument();
        $document->resolveExternals = false;
        $document->substituteEntities = false;
        if (! @$document->loadXML($xml, LIBXML_NONET | LIBXML_NOERROR | LIBXML_NOWARNING) || $document->doctype !== null) throw new RuntimeException('Invalid feed XML.');
        if (! in_array($document->documentElement?->localName, ['rss','feed','RDF'], true)) throw new RuntimeException('URL did not return an RSS or Atom feed.');
        $xpath = new \DOMXPath($document);
        $rows = [];
        foreach ($xpath->query('//*[local-name()="item" or local-name()="entry"]') ?: [] as $node) {
            if (count($rows) >= 30) break;
            $title = $xpath->evaluate('string(./*[local-name()="title"][1])', $node);
            $link = $xpath->evaluate('string(./*[local-name()="link" and (not(@rel) or @rel="alternate")][1]/@href)', $node)
                ?: $xpath->evaluate('string(./*[local-name()="link"][1])', $node);
            $description = $xpath->evaluate('string(./*[local-name()="description" or local-name()="summary" or local-name()="content"][1])', $node);
            // Atom updated alone is not the original publication date.
            $published = trim($xpath->evaluate('string(./*[local-name()="pubDate" or local-name()="published" or local-name()="date"][1])', $node));
            if (! $published || strlen($published) > 100 || ! preg_match('/\b\d{4}\b/', $published) || ! self::allowedUrl(trim($link), $settings)) continue;
            try { $date = new DateTimeImmutable($published); } catch (\Exception) { continue; }
            if ($date > new DateTimeImmutable()) continue;
            $candidate = CareerTrendResearch::candidate(['url'=>trim($link),'title'=>$title,'description'=>$description,'page_age'=>$date->format('Y-m-d')], $settings);
            if ($candidate) $rows[$candidate['url']] = $candidate;
        }
        return array_values($rows);
    }

    public function ingest(string $url, array $settings): int
    {
        $rows = array_map(static fn (array $item): array => [
            'canonical_url'=>$item['url'], 'publisher'=>$item['publisher'], 'published_at'=>$item['date'],
            'research_page_date'=>null, 'feed_key'=>hash('sha256', $url), 'content_hash'=>hash('sha256', $item['excerpt']),
            'rights_status'=>'research', 'verified_by'=>null, 'excerpt_encrypted'=>Crypt::encryptString($item['excerpt']),
            'created_at'=>now(), 'updated_at'=>now(),
        ], $this->fetch($url, $settings));
        return $rows ? DB::table('trend_sources')->insertOrIgnore($rows) : 0;
    }
}
