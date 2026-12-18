<?php

namespace App\Domain\Trends;

use Illuminate\Database\Query\Builder;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Support\Carbon;

final class TrendReports
{
    public static function published(): Builder
    {
        return DB::table('trend_articles')->where('status', 'published')->where('published_at', '<=', now());
    }

    public static function listing(): Builder
    {
        return self::published()->where('listed', true);
    }

    public static function columns(): array
    {
        return ['id', 'slug', 'title', 'summary', 'category', 'ai_generated', 'published_at', 'presentation'];
    }

    public static function sources(Collection $rows): Collection
    {
        if ($rows->isEmpty()) return collect();
        return DB::table('trend_article_sources as a')->join('trend_sources as s', 's.id', '=', 'a.source_id')
            ->whereIn('a.article_id', $rows->pluck('id'))->whereIn('s.rights_status', ['verified','research'])
            ->orderBy('s.id')->get(['a.article_id', 's.publisher as title', 's.canonical_url as url'])->groupBy('article_id');
    }

    public static function presentation(object $row): array
    {
        return json_decode($row->presentation ?? '{}', true) ?: [];
    }

    public static function readingMinutes(string $body, int $wordsPerMinute = 130): int
    {
        $words = preg_split('/\s+/u', trim($body), -1, PREG_SPLIT_NO_EMPTY) ?: [];
        return min(120, max(1, (int) ceil(count($words) / max(80, $wordsPerMinute))));
    }

    public static function serialize(object $row, Collection $sources, bool $detail = false, int $readingSpeed = 130): array
    {
        $meta = self::presentation($row);
        $articleSources = array_column($meta['articleSources'] ?? [], null, 'url');
        $verified = $sources->get($row->id, collect())->map(function ($source) use ($articleSources) {
            $detail = $articleSources[$source->url] ?? null;
            return ['title' => $detail['publisher'] ?? $source->title, 'url' => $source->url,
                ...($detail ? ['sourceId' => $detail['id'], 'reportTitle' => $detail['title'], 'description' => $detail['published_date']] : [])];
        })->all();
        $result = [
            'reactionCount' => (int) ($row->reaction_count ?? 0), 'commentCount' => (int) ($row->comment_count ?? 0), 'viewerReaction' => $row->viewer_reaction ?? null, 'saved' => (bool) ($row->saved ?? false),
            'publishedAt' => Carbon::parse($row->published_at)->toIso8601String(),
            'slug' => $row->slug, 'title' => $row->title, 'summary' => $row->summary, 'category' => $row->category,
            'classification' => $row->ai_generated ? 'AI Analysis' : (($verified || ! empty($meta['sources'])) ? 'Industry Source' : 'Editorial report'),
            'date' => Carbon::parse($row->published_at)->toIso8601String(), 'readMinutes' => $meta['readMinutes'] ?? 1,
            'thumbnail' => $row->ai_generated && empty($meta['sample']) ? TrendCover::url($row->slug, $meta['thumbnail'] ?? $meta['hero'] ?? null) : ($meta['thumbnail'] ?? TrendCover::LEGACY_PLACEHOLDER), 'attribution' => $meta['attribution'] ?? '',
            'sources' => $verified ?: ($meta['sources'] ?? []),
            ...array_intersect_key($meta, array_flip(['articleType', 'geography', 'tags', 'eventDate', 'imageAlt'])), 'sample' => (bool) ($meta['sample'] ?? false),
        ];
        if ($detail) {
            $result += array_intersect_key($meta, array_flip(['articleTitle', 'articleLead', 'articleCategoryLabel', 'hero', 'intro', 'listingDate', 'readerPresentation']));
            if ($row->ai_generated && empty($meta['sample'])) $result['hero'] = TrendCover::url($row->slug, $meta['hero'] ?? $meta['thumbnail'] ?? null);
            $result['intro'] ??= '';
            $result['readMinutes'] = $meta['readMinutes'] ?? self::readingMinutes($row->body_markdown, $readingSpeed);
            $result['sections'] = json_decode($row->sections ?? '[]', true) ?: [];
            // Markdown is rendered as sanitized HTML; raw HTML and unsafe protocols are disabled.
            $markdown = $row->body_markdown;
            // New editorial drafts store the exact takeaway block, so editing the article updates the box too.
            if ($row->ai_generated && ($meta['editorialTemplateVersion'] ?? 1) === 2) $result['keyTakeaway'] = null;
            if ($row->ai_generated && isset($meta['keyTakeawayBlock'])) {
                $blocks = preg_split('/\n[ \t]*\n/', trim(str_replace(["\r\n", "\r"], "\n", $markdown)), -1, PREG_SPLIT_NO_EMPTY) ?: [];
                $index = $meta['keyTakeawayBlock'];
                if (is_int($index) && isset($blocks[$index])) {
                    $result['keyTakeaway'] = $blocks[$index];
                    unset($blocks[$index]);
                    $markdown = implode("\n\n", $blocks);
                }
            }
            $html = Str::markdown($markdown, ['html_input' => 'strip', 'allow_unsafe_links' => false, 'max_nesting_level' => 20, 'max_delimiters_per_line' => 500]);
            // The shared page banner remains the only H1.
            $html = str_replace(['<h1>', '</h1>'], ['<h2>', '</h2>'], $html);
            // Older AI reports stored these template labels as plain paragraphs.
            // Promote only exact standalone labels in the sanitized presentation;
            // never rewrite the stored Markdown or source text.
            if ($row->ai_generated) {
                foreach (['Executive summary', 'Evidence highlights', 'Practical implications for the audience', 'Actions for stakeholders', 'Source notes and limitations', 'Source URLs'] as $heading) {
                    $html = str_replace('<p>'.$heading.'</p>', '<h2>'.$heading.'</h2>', $html);
                }
            }
            $result['bodyHtml'] = $html;
            $result['readerDocument'] = isset($meta['readerDocument']) && is_array($meta['readerDocument'])
                ? InsightReaderDocument::approvedDocument($meta['readerDocument'], $verified)
                : InsightReaderDocument::fromSanitizedHtml($html, $verified);
        }
        return $result;
    }
}
