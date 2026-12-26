<?php

namespace App\Domain\Newsletter\Services;

/** Reader-owned visual accents; the writer supplies Markdown text, never a widget or icon URL. */
final class NewsletterCallout
{
    public const LABELS = ['TIP' => 'Practical tip', 'NOTE' => 'Context', 'CAUTION' => 'Watch out', 'STAT' => 'Evidence in numbers'];

    public const INSTRUCTIONS = <<<'PROMPT'
Reader presentation: retain the saved word range, enrichment settings and editorial policy. Develop the body with concrete context, why the subject matters, evidence and practical implications instead of repeating the summary. Vary the order and number of story-specific sections; select presentation blocks appropriate to this article. In Markdown, you can introduce a useful callout using a blockquote with the first line exactly "> [!TIP]", "> [!NOTE]", "> [!CAUTION]" or "> [!STAT]" followed by a quoted paragraph. Choose only useful callouts; avoid decorative repetition, copied takeaways or unrelated promotion. TIP is actionable guidance; NOTE adds relevant context; CAUTION flags a real limitation. For STAT, bold the important figure using Markdown syntax. Use only figures literally supplied by the selected sources, with the publisher, unit, time period and population/denominator where applicable. If there is no supporting numeric evidence, omit STAT and use qualitative guidance instead. Never invent a statistic, chart data or claim from model memory, never treat the editorial kind Evergreen as a topic tag, and never insert arbitrary HTML, scripts, external icons or advertisements. For graphs use optional Markdown blocks "> [!BAR]" for categorical comparisons or "> [!LINE]" for an ordered time series, then 2–8 quoted lines in the exact form "Measure and unit | 42" (signed decimals, shared unit, no % in the numeric column). For part-to-whole evidence use "> [!PIE]" followed by 2–8 mutually exclusive, exhaustive rows in the form "Category (%) | 42" (percentages must total 100 within rounding tolerance). Do not use PIE for overlapping survey answers or incomplete categories. For relationships use "> [!MAP]" then 2–6 lines in the form "Concept | Related concept"; the application draws the relationship pairs without inventing edges. Put source attribution, period/denominator and explanation in the surrounding prose. The reader renders these blocks as accessible graphs or diagrams, not model-supplied markup. Prefer these trusted visual blocks over inline SVG; a valid MAP, BAR, LINE or PIE satisfies the configured diagram requirement. Use graphs only for actual comparable numbers in the selected source text, relationship maps only for relationships supported by the article, and never with arbitrary placeholder values. When enrichment.visuals is off, omit STAT, BAR, LINE, PIE, MAP and optional data visuals; otherwise honor its table/chart requirements. Use specific topical tags, such as the technology, method or practice actually discussed.
PROMPT;

    public static function decorate(\DOMElement $root): void
    {
        foreach (iterator_to_array($root->getElementsByTagName('blockquote')) as $quote) {
            $paragraph = $quote->firstChild;
            if (! $paragraph instanceof \DOMElement || $paragraph->tagName !== 'p') {
                continue;
            }
            $text = $paragraph->textContent;
            if (preg_match('/^\[!(BAR|LINE|PIE|MAP)\]\s*\R/', $text, $visual)) {
                self::renderVisual($quote, $visual[1], substr($text, strlen($visual[0])));
                continue;
            }
            if (! preg_match('/^\[!(TIP|NOTE|CAUTION|STAT)\](?:\s|$)/', $text, $match)) {
                continue;
            }
            // Only an initial literal text marker creates a callout. Existing quoted markup stays intact.
            $first = $paragraph->firstChild;
            if (! $first instanceof \DOMText || ! str_starts_with($first->data, $match[0])) {
                continue;
            }
            $first->data = ltrim(substr($first->data, strlen($match[0])));
            $doc = $root->ownerDocument;
            $label = $doc->createElement('strong');
            $label->setAttribute('class', 'newsletter-callout-label');
            $label->appendChild($doc->createTextNode(self::LABELS[$match[1]]));
            $quote->setAttribute('class', 'newsletter-callout newsletter-callout-'.strtolower($match[1]));
            $quote->insertBefore($label, $paragraph);
        }
    }

    /** Use the supplied labels as text nodes and generate every visual element ourselves. */
    private static function renderVisual(\DOMElement $quote, string $kind, string $body): void
    {
        $rows = [];
        foreach (preg_split('/\R/u', trim($body)) ?: [] as $line) {
            $pair = array_map('trim', explode('|', $line));
            if (count($pair) !== 2 || $pair[0] === '' || $pair[1] === '' || mb_strlen($pair[0]) > 100 || mb_strlen($pair[1]) > 100) {
                return;
            }
            if ($kind !== 'MAP' && (! preg_match('/^-?\d{1,12}(?:\.\d{1,6})?$/D', $pair[1]) || ! is_finite((float) $pair[1]))) {
                return;
            }
            $rows[] = $pair;
        }
        if (count($rows) < 2 || count($rows) > ($kind === 'MAP' ? 6 : 8)) return;
        if ($kind === 'PIE') {
            $shares = array_map('floatval', array_column($rows, 1));
            if (min($shares) < 0 || max($shares) > 100 || abs(array_sum($shares) - 100) > .101 || count(array_filter($shares, static fn ($share) => $share > 0)) < 2
                || count(array_unique(array_column($rows, 0))) !== count($rows)
                || count(array_filter(array_column($rows, 0), static fn ($label) => str_contains($label, '%'))) !== count($rows)) return;
        }
        $doc = $quote->ownerDocument;
        $figure = $doc->createElement('figure');
        $figure->setAttribute('class', 'newsletter-visual newsletter-visual-'.strtolower($kind));
        $caption = $doc->createElement('figcaption');
        $caption->appendChild($doc->createTextNode(match ($kind) {'BAR' => 'Comparison', 'LINE' => 'Trend over time', 'PIE' => 'Share of the whole (%)', default => 'How the concepts connect'}));
        $figure->appendChild($caption);
        if ($kind === 'MAP') {
            $list = $doc->createElement('ul');
            foreach ($rows as [$left, $right]) {
                $li = $doc->createElement('li');
                foreach ([$left, '↔', $right] as $index => $label) {
                    $span = $doc->createElement('span');
                    if ($index === 1) $span->setAttribute('aria-label', 'relates to');
                    $span->appendChild($doc->createTextNode($label));
                    $li->appendChild($span);
                }
                $list->appendChild($li);
            }
            $figure->appendChild($list);
        } else {
            $values = array_map('floatval', array_column($rows, 1));
            $min = min(0, ...$values);
            $max = max(0, ...$values);
            $range = max(0.000001, $max - $min);
            if ($kind === 'PIE') {
                $svg = $doc->createElement('svg');
                $svg->setAttribute('viewBox', '0 0 120 120');
                $svg->setAttribute('aria-hidden', 'true');
                $offset = 0;
                foreach ($values as $i => $value) {
                    if ($value <= 0) continue;
                    $share = 100 * $value / array_sum($values);
                    $circle = $doc->createElement('circle');
                    foreach (['cx'=>'60', 'cy'=>'60', 'r'=>'39', 'fill'=>'none', 'stroke-width'=>'36', 'pathLength'=>'100', 'stroke-dasharray'=>round($share, 4).' '.round(100-$share, 4), 'stroke-dashoffset'=>(string) round(-$offset, 4), 'transform'=>'rotate(-90 60 60)', 'class'=>'newsletter-slice-'.$i] as $key=>$attribute) {
                        $circle->setAttribute($key, $attribute);
                    }
                    $svg->appendChild($circle);
                    $offset += $share;
                }
                $figure->appendChild($svg);
            }
            if ($kind === 'LINE') {
                $svg = $doc->createElement('svg');
                $svg->setAttribute('viewBox', '0 0 300 120');
                $svg->setAttribute('aria-hidden', 'true');
                $points = [];
                foreach ($values as $i => $value) {
                    $points[] = (10 + 280 * $i / (count($values) - 1)).','.round(110 - (100 * ($value - $min) / $range), 3);
                }
                $line = $doc->createElement('polyline');
                $line->setAttribute('points', implode(' ', $points));
                $line->setAttribute('fill', 'none');
                $line->setAttribute('stroke', 'currentColor');
                $line->setAttribute('stroke-width', '2');
                $svg->appendChild($line);
                $figure->appendChild($svg);
            }
            // Exact labels and original values are always available, including to screen readers.
            $list = $doc->createElement('ul');
            foreach ($rows as $i => [$label, $value]) {
                $li = $doc->createElement('li');
                if ($kind === 'PIE') $li->setAttribute('class', 'newsletter-slice-'.$i);
                foreach ([$label, $kind === 'PIE' ? $value.'%' : $value] as $part) {
                    $span = $doc->createElement('span');
                    $span->appendChild($doc->createTextNode($part));
                    $li->appendChild($span);
                }
                if ($kind === 'BAR') {
                    $svg = $doc->createElement('svg');
                    $svg->setAttribute('viewBox', '0 0 100 4');
                    $svg->setAttribute('aria-hidden', 'true');
                    $zero = -100 * $min / $range;
                    $end = 100 * ((float) $value - $min) / $range;
                    $rect = $doc->createElement('rect');
                    $rect->setAttribute('x', (string) round(min($zero, $end), 3));
                    $rect->setAttribute('width', (string) round(abs($end - $zero), 3));
                    $rect->setAttribute('height', '4');
                    $rect->setAttribute('fill', 'currentColor');
                    $svg->appendChild($rect);
                    $li->appendChild($svg);
                }
                $list->appendChild($li);
            }
            $figure->appendChild($list);
        }
        $quote->parentNode?->replaceChild($figure, $quote);
    }

    /** A conservative evidence screen, not a semantic fact checker. Unmatched figures require editorial review. */
    public static function unsupportedStatistics(string $markdown, array $sources): bool
    {
        preg_match_all('/^\s*>\s*\[!(?:STAT|BAR|LINE|PIE)\]\s*\R((?:[ \t]*>.*(?:\R|$))*)/m', $markdown, $statBlocks);
        $evidence = implode("\n", array_map(static fn (array $source): string => ($source['title'] ?? '').' '.($source['snippet'] ?? ''), $sources));
        $numbers = static function (string $text): array {
            // An attached sign is meaningful, except when the dash follows another word/number
            // (e.g. the second year in 2025-2026). Unicode minus is equivalent to ASCII minus.
            preg_match_all('/(?<![\pL\pN])[-−+]?(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)?(?:\s*%)?(?![\pL\pN])/u', $text, $matches);
            return array_map(static fn (string $number): string => ltrim(str_replace('−', '-', preg_replace('/[,\s]/', '', $number) ?? $number), '+'), $matches[0]);
        };
        $known = $numbers($evidence);
        foreach ($statBlocks[1] as $block) {
            // Graph columns explicitly marked '%' must match percentages, not bare counts.
            $block = preg_replace('/^(>[^\n]*%[^\n]*\|[ \t]*[-−+]?\d+(?:\.\d+)?)[ \t]*$/mu', '$1%', $block) ?? $block;
            $claims = $numbers($block);
            if ($claims === [] || array_diff($claims, $known) !== []) {
                return true;
            }
        }
        // SVG coordinate numbers are drawing instructions, not evidence. Examine its visible text only.
        preg_match_all('~<svg\b.*?</svg>~is', $markdown, $charts);
        foreach ($charts[0] as $chart) {
            preg_match_all('~<text\b[^>]*>(.*?)</text>~is', $chart, $labels);
            if (array_diff($numbers(html_entity_decode(strip_tags(implode(' ', $labels[1])))), $known) !== []) {
                return true;
            }
        }

        return false;
    }
}
