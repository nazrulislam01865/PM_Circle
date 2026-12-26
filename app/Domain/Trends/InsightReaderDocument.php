<?php

namespace App\Domain\Trends;

use DOMDocument;
use DOMElement;

/** Reader contract derived from the approved, sanitized article revision. */
final class InsightReaderDocument
{
    public static function validPie(array $items, mixed $unit): bool
    {
        if ($unit !== '%' || count($items) < 2 || count($items) > 8) return false;
        $values = $labels = [];
        foreach ($items as $item) {
            if (! is_array($item) || ! is_string($item[0] ?? null) || trim($item[0]) === '' || mb_strlen($item[0]) > 100 || ! is_numeric($item[1] ?? null)) return false;
            $value = (float) $item[1];
            if (! is_finite($value) || $value < 0 || $value > 100) return false;
            $values[] = $value;
            $labels[] = mb_strtolower(trim($item[0]));
        }
        return abs(array_sum($values) - 100) <= .101 && count(array_filter($values)) >= 2 && count(array_unique($labels)) === count($labels);
    }

    public static function fromApprovedAiSections(array $sections, array $sources): array
    {
        $known = array_fill_keys(array_column($sources, 'id'), true);
        $blocks = [];
        foreach ($sections as $section) {
            $ids = array_values(array_unique($section['source_ids'] ?? []));
            if (! $ids || array_diff($ids, array_keys($known))) throw new \InvalidArgumentException('Article block has unverified sources.');
            $kind = $section['kind'] ?? 'paragraph';
            $hasTitle = is_string($section['title'] ?? null) && trim($section['title']) !== '';
            $hasHeading = is_string($section['heading'] ?? null) && trim($section['heading']) !== '';
            if ($hasHeading && ! ($kind === 'callout' && ! $hasTitle)) {
                $blocks[] = ['type' => 'heading', 'text' => $section['heading'], 'level' => (int) ($section['level'] ?? 2)];
            }

            switch ($kind) {
                case 'key_takeaway':
                case 'callout':
                    $calloutTitle = $hasTitle ? $section['title'] : ($kind === 'callout' && $hasHeading ? $section['heading'] : null);
                    foreach ($section['paragraphs'] ?? [] as $paragraph) {
                        if (! is_string($paragraph) || trim($paragraph) === '') continue;
                        $block = ['type' => 'callout', 'text' => $paragraph, 'sourceIds' => $ids];
                        if ($calloutTitle !== null) $block['title'] = $calloutTitle;
                        if ($kind === 'key_takeaway') $block['takeaway'] = true;
                        $blocks[] = $block;
                    }
                    break;
                case 'stats':
                    if (! empty($section['items'])) {
                        $items = array_values(array_map(
                            static fn ($item) => is_array($item) && count($item) >= 2 ? [(string) $item[0], (string) $item[1]] : $item,
                            $section['items']
                        ));
                        $block = ['type' => 'stats', 'items' => $items, 'sourceIds' => $ids];
                        if (is_string($section['caption'] ?? null) && trim($section['caption']) !== '') $block['caption'] = $section['caption'];
                        $blocks[] = $block;
                    }
                    break;
                case 'chart':
                    if (! empty($section['items']) && is_string($section['title'] ?? null)) {
                        $items = array_values(array_map(
                            static fn ($item) => is_array($item) && count($item) >= 2 ? [(string) $item[0], is_int($item[1]) ? $item[1] : (float) $item[1]] : $item,
                            $section['items']
                        ));
                        $block = ['type' => 'chart', 'title' => $section['title'], 'items' => $items, 'sourceIds' => $ids];
                        if (($section['chart_type'] ?? null) === 'pie' && ! self::validPie($items, $section['unit'] ?? null)) throw new \InvalidArgumentException('Invalid part-to-whole chart.');
                        if (in_array($section['chart_type'] ?? null, ['bar', 'line', 'pie', 'table'], true)) $block['chartType'] = $section['chart_type'];
                        if (is_string($section['unit'] ?? null)) $block['unit'] = $section['unit'];
                        if (is_string($section['note'] ?? null)) $block['note'] = $section['note'];
                        if (is_string($section['caption'] ?? null) && trim($section['caption']) !== '') $block['caption'] = $section['caption'];
                        $blocks[] = $block;
                    }
                    break;
                case 'table':
                    if (! empty($section['headers']) && ! empty($section['rows'])) {
                        $block = ['type' => 'table', 'headers' => $section['headers'], 'rows' => $section['rows'], 'sourceIds' => $ids];
                        if (is_string($section['title'] ?? null)) $block['title'] = $section['title'];
                        if (is_string($section['caption'] ?? null) && trim($section['caption']) !== '') $block['caption'] = $section['caption'];
                        $blocks[] = $block;
                    }
                    break;
                case 'list':
                    if (! empty($section['items'])) $blocks[] = ['type' => 'list', 'items' => $section['items'], 'ordered' => ! empty($section['ordered']), 'sourceIds' => $ids];
                    break;
                case 'quote':
                    foreach ($section['paragraphs'] ?? [] as $paragraph) {
                        if (! is_string($paragraph) || trim($paragraph) === '') continue;
                        $blocks[] = ['type' => 'quote', 'text' => $paragraph, 'attribution' => $section['attribution'] ?? null, 'sourceIds' => $ids];
                    }
                    break;
                case 'image':
                    $blocks[] = ['type' => 'image', 'photo' => $section['photo'] ?? null, 'alt' => $section['alt'] ?? null, 'caption' => $section['caption'] ?? null, 'sourceIds' => $ids];
                    break;
                default:
                    foreach ($section['paragraphs'] ?? [] as $paragraph) {
                        if (! is_string($paragraph) || trim($paragraph) === '') continue;
                        $blocks[] = ['type' => 'paragraph', 'text' => $paragraph, 'sourceIds' => $ids];
                    }
            }
        }
        return ['schemaVersion' => 1, 'blocks' => $blocks, 'sources' => array_values($sources)];
    }

    public static function approvedDocument(array $document, array $verifiedSources): ?array
    {
        if (($document['schemaVersion'] ?? null) !== 1 || ! is_array($document['blocks'] ?? null) || ! is_array($document['sources'] ?? null) || $document['blocks'] === [] || count($document['blocks']) > 300) return null;
        $verified = array_column($verifiedSources, null, 'sourceId');
        $sources = [];
        foreach ($document['sources'] as $source) {
            if (! is_array($source) || ! is_string($source['id'] ?? null) || ! is_string($source['url'] ?? null) || ! isset($verified[$source['id']]) || $verified[$source['id']]['url'] !== $source['url']) return null;
            $sources[] = $source;
        }
        $sourceIds = array_column($sources, 'id');
        $blocks = [];
        foreach ($document['blocks'] as $block) {
            if (! is_array($block) || ! is_string($block['type'] ?? null)) return null;
            $type = $block['type'];
            $validTypes = ['heading', 'paragraph', 'callout', 'list', 'stats', 'chart', 'table', 'quote', 'image', 'code'];
            if (! in_array($type, $validTypes, true)) continue;

            $ids = isset($block['sourceIds']) && is_array($block['sourceIds']) ? array_values(array_unique($block['sourceIds'])) : [];
            if ($ids && array_diff($ids, $sourceIds)) return null;

            $entry = ['type' => $type];
            switch ($type) {
                case 'heading':
                    if (! is_string($block['text'] ?? null) || trim($block['text']) === '') return null;
                    $entry += ['text' => $block['text'], 'level' => min(max((int) ($block['level'] ?? 2), 2), 4)];
                    break;
                case 'paragraph':
                case 'callout':
                case 'quote':
                    if (! is_string($block['text'] ?? null) || trim($block['text']) === '') return null;
                    $entry += ['text' => $block['text'], 'sourceIds' => $ids];
                    if ($type === 'callout' && is_string($block['title'] ?? null)) $entry['title'] = $block['title'];
                    if ($type === 'callout' && ($block['takeaway'] ?? null) === true) $entry['takeaway'] = true;
                    if ($type === 'quote' && is_string($block['attribution'] ?? null)) $entry['attribution'] = $block['attribution'];
                    break;
                case 'list':
                    if (! is_array($block['items'] ?? null) || $block['items'] === []) return null;
                    $entry += ['items' => array_values(array_filter($block['items'], 'is_string')), 'sourceIds' => $ids];
                    if (! empty($block['ordered'])) $entry['ordered'] = true;
                    break;
                case 'stats':
                    if (! is_array($block['items'] ?? null) || $block['items'] === []) return null;
                    $entry += ['items' => array_values($block['items']), 'sourceIds' => $ids];
                    if (is_string($block['caption'] ?? null) && trim($block['caption']) !== '' && mb_strlen($block['caption']) <= 500) $entry['caption'] = $block['caption'];
                    break;
                case 'chart':
                    if (! is_string($block['title'] ?? null) || ! is_array($block['items'] ?? null) || $block['items'] === []) return null;
                    $entry += ['title' => $block['title'], 'items' => array_values($block['items']), 'sourceIds' => $ids];
                    if (($block['chartType'] ?? null) === 'pie' && ! self::validPie($block['items'], $block['unit'] ?? null)) return null;
                    if (in_array($block['chartType'] ?? null, ['bar', 'line', 'pie', 'table'], true)) $entry['chartType'] = $block['chartType'];
                    if (is_string($block['unit'] ?? null)) $entry['unit'] = $block['unit'];
                    if (is_string($block['note'] ?? null)) $entry['note'] = $block['note'];
                    if (is_string($block['caption'] ?? null) && trim($block['caption']) !== '' && mb_strlen($block['caption']) <= 500) $entry['caption'] = $block['caption'];
                    break;
                case 'table':
                    if (! is_array($block['headers'] ?? null) || ! is_array($block['rows'] ?? null)) return null;
                    $entry += ['headers' => $block['headers'], 'rows' => $block['rows'], 'sourceIds' => $ids];
                    if (is_string($block['title'] ?? null)) $entry['title'] = $block['title'];
                    if (is_string($block['caption'] ?? null) && trim($block['caption']) !== '' && mb_strlen($block['caption']) <= 500) $entry['caption'] = $block['caption'];
                    break;
                case 'image':
                    $entry['sourceIds'] = $ids;
                    if (is_string($block['photo'] ?? null)) $entry['photo'] = $block['photo'];
                    if (is_string($block['alt'] ?? null)) $entry['alt'] = $block['alt'];
                    if (is_string($block['caption'] ?? null)) $entry['caption'] = $block['caption'];
                    break;
                case 'code':
                    if (is_string($block['text'] ?? null)) $entry['text'] = $block['text'];
                    break;
            }
            $blocks[] = $entry;
        }
        return ['schemaVersion' => 1, 'blocks' => $blocks, 'sources' => $sources];
    }

    public static function fromSanitizedHtml(string $html, array $sources): array
    {
        $dom = new DOMDocument();
        $previous = libxml_use_internal_errors(true);
        try {
            $dom->loadHTML('<?xml encoding="utf-8"?><main>'.$html.'</main>', LIBXML_HTML_NOIMPLIED | LIBXML_HTML_NODEFDTD);
        } finally {
            libxml_clear_errors();
            libxml_use_internal_errors($previous);
        }
        $root = $dom->getElementsByTagName('main')->item(0);
        $blocks = [];
        if ($root) foreach ($root->childNodes as $node) {
            if (! $node instanceof DOMElement) continue;
            $type = match (strtolower($node->tagName)) {
                'h2', 'h3', 'h4' => 'heading',
                'p' => $node->getElementsByTagName('img')->length ? 'image' : 'paragraph',
                'ul', 'ol' => 'list',
                'aside' => 'callout',
                'blockquote' => 'quote',
                'table' => 'table',
                'pre' => 'code',
                default => null,
            };
            if ($type === null) continue;
            $blocks[] = [
                'type' => $type,
                'html' => $dom->saveHTML($node),
                ...($type === 'heading' ? ['text' => trim($node->textContent), 'level' => (int) substr($node->tagName, 1)] : []),
            ];
        }
        return ['schemaVersion' => 1, 'blocks' => $blocks, 'sources' => $sources];
    }
}
