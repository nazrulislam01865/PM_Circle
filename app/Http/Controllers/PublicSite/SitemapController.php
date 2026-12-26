<?php

namespace App\Http\Controllers\PublicSite;

use App\Domain\Billing\Policies\FreeRelease;
use App\Models\HomePageContent;
use App\Models\LearningCourse;
use App\Support\Admin\ModuleControl;
use App\Support\Admin\PageVisibility;
use App\Support\ApplicationPath;
use App\Support\Home\GrowthPublicContent;
use Illuminate\Http\Response;
use XMLWriter;

final class SitemapController
{
    public function __invoke(): Response
    {
        // Never construct search-index URLs from the incoming Host header or a
        // signed-in member's access. Always use the configured canonical origin.
        $origin = rtrim((string) config('app.url'), '/');
        $parts = parse_url($origin);
        abort_unless(is_array($parts)
            && in_array($parts['scheme'] ?? '', ['http', 'https'], true)
            && ! empty($parts['host'])
            && ! isset($parts['user']) && ! isset($parts['pass'])
            && ! isset($parts['query']) && ! isset($parts['fragment'])
            && empty($parts['path']), 503);

        // Read the current guest visibility settings from the primary, not an
        // eventually-consistent public cache. Missing/disabled rows fail closed
        // where the corresponding public routes do.
        $settings = HomePageContent::query()->useWritePdo()
            ->whereIn('key', [PageVisibility::KEY, ModuleControl::KEY])
            ->get(['key', 'content'])->keyBy('key');
        $rules = [
            ...FreeRelease::visibilityRules(),
            ...ModuleControl::disabled($settings->get(ModuleControl::KEY)?->content ?? [], ModuleControl::PUBLIC),
            ...PageVisibility::disabled($settings->get(PageVisibility::KEY)?->content ?? []),
        ];
        $allowed = static fn (string $path): bool => PageVisibility::blocked($rules, $path) === null;
        $xml = new XMLWriter;
        $xml->openMemory();
        $xml->startDocument('1.0', 'UTF-8');
        $xml->startElement('urlset');
        $xml->writeAttribute('xmlns', 'http://www.sitemaps.org/schemas/sitemap/0.9');
        $count = 0;
        $add = static function (string $path) use ($xml, $origin, $allowed, &$count): void {
            // Keep below the sitemap protocol's 50,000-URL limit.
            if ($count >= 45000 || ! $allowed($path)) {
                return;
            }
            $xml->startElement('url');
            $xml->writeElement('loc', $origin.ApplicationPath::url($path));
            $xml->endElement();
            $count++;
        };
        foreach (['/', '/about', '/discover-pm', '/terms', '/privacy', '/refund-policy', '/help-center', '/learning', '/daily-challenge'] as $path) {
            $add($path);
        }

        $catalogs = [
            '/learning' => [LearningCourse::query()->useWritePdo()->where('is_published', true), '/learning/courses/'],
            '/daily-challenge' => [GrowthPublicContent::challenges()->useWritePdo(), '/scenarios/'],
        ];
        if (config('newsletter.enabled')) {
            $add('/newsroom');
            $catalogs['/newsroom'] = [GrowthPublicContent::newsroom()->useWritePdo(), '/newsroom/'];
        }
        // Deliberately omit account pages, personal profiles, user-generated
        // posts, previews, deprecated aliases, actions, downloads and APIs.
        foreach ($catalogs as $listing => [$query, $detail]) {
            if (! $allowed($listing)) {
                continue;
            }
            foreach ($query->select('id', 'slug')->lazyById(500) as $row) {
                if ($count >= 45000) break 2;
                $slug = $row->slug;
                if (! is_string($slug) || strlen($slug) > 200 || ! preg_match('/^[a-z0-9-]+$/D', $slug)
                    || preg_match('/^(?:workspace-demo-|demo-|test-|dummy-)/', $slug)) {
                    continue;
                }
                $add($detail.$slug);
            }
        }
        $xml->endElement();
        $xml->endDocument();

        return response($xml->outputMemory(), 200, [
            'Content-Type' => 'application/xml; charset=UTF-8',
            // Revocations should affect the next read, not a stale sitemap cache.
            'Cache-Control' => 'no-store',
        ]);
    }
}
