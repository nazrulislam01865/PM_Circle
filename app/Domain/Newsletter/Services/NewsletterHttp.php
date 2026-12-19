<?php

namespace App\Domain\Newsletter\Services;

use App\Domain\Careers\Services\CareerTrendResearch;
use App\Domain\Careers\Services\InsightFeedIngestion;

/** The module's only outbound web access: approved feeds and a check that cited pages are live. */
class NewsletterHttp
{
    public function __construct(private readonly InsightFeedIngestion $feeds) {}

    /** Reuse the hardened feed reader (public DNS, pinned TLS, size and XML limits). */
    public function feed(string $url, int $freshnessDays): array
    {
        return $this->feeds->fetch($url, ['lookback_days' => $freshnessDays]);
    }

    public function live(string $url): bool
    {
        $url = CareerTrendResearch::canonicalUrl($url);
        if ($url === null) {
            return false;
        }
        $host = strtolower((string) parse_url($url, PHP_URL_HOST));
        $addresses = gethostbynamel($host) ?: [];
        if (! $addresses || array_filter($addresses, static fn ($ip) => ! filter_var($ip, FILTER_VALIDATE_IP, FILTER_FLAG_IPV4 | FILTER_FLAG_GLOBAL_RANGE))) {
            return false;
        }
        $handle = curl_init($url);
        if ($handle === false) {
            return false;
        }
        $received = 0;
        curl_setopt_array($handle, [
            // Pin the validated address. Redirects are not followed, but do prove that the page still resolves.
            CURLOPT_RESOLVE => [$host.':443:'.$addresses[0]], CURLOPT_PROXY => '', CURLOPT_IPRESOLVE => CURL_IPRESOLVE_V4,
            CURLOPT_FOLLOWLOCATION => false, CURLOPT_PROTOCOLS => CURLPROTO_HTTPS, CURLOPT_SSL_VERIFYPEER => true, CURLOPT_SSL_VERIFYHOST => 2,
            CURLOPT_CONNECTTIMEOUT => 3, CURLOPT_TIMEOUT => 6, CURLOPT_USERAGENT => 'PMwaypoint newsletter link check',
            // Only the status is needed, so stop after the first body bytes.
            CURLOPT_WRITEFUNCTION => static function ($handle, string $chunk) use (&$received): int {
                $received += strlen($chunk);

                return $received > 4096 ? 0 : strlen($chunk);
            },
        ]);
        try {
            curl_exec($handle);
            $status = (int) curl_getinfo($handle, CURLINFO_RESPONSE_CODE);
        } finally {
            curl_close($handle);
        }

        return $status >= 200 && $status < 400;
    }
}
