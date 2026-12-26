<?php

namespace App\Domain\Newsletter\Services;

/** Reader-owned visual accents; the writer supplies Markdown text, never a widget or icon URL. */
final class NewsletterCallout
{
    public const LABELS = ['TIP' => 'Practical tip', 'NOTE' => 'Context', 'CAUTION' => 'Watch out', 'STAT' => 'Evidence in numbers'];

    public const INSTRUCTIONS = <<<'PROMPT'
Reader presentation policy (supersedes any earlier fixed section count, template or mandatory visual pairing): choose sections, headings, block order and their emphasis for this article's purpose and evidence. No heading quota. A concise narrative without headings or visuals is valid. Do not force the same template or add a table and a chart to meet a quota. Preserve editorial scope, word range, published limits, source and disclosure rules. Use specific topic tags, never the editorial fallback label Evergreen as a topic tag.
enrichment.visuals: "always" means the AI may choose helpful visuals, including none. Use a GFM comparison table for precise comparisons; a relationship diagram for an actual dependency; a statistical highlight for one important supported number; different graph types for appropriate data. "when_data" permits only visuals presenting figures actually supplied by the selected sources; otherwise use prose. "off" means omit all tables, charts, diagrams and statistical highlights. Qualitative icon-led context, useful tips and cautions may use Markdown blockquotes starting with "> [!NOTE]", "> [!TIP]" or "> [!CAUTION]", followed by quoted text. Never manufacture a visual or ask for extra evidence calls.
For "> [!STAT]", give a quoted paragraph with the important number in bold. For "> [!BAR]" (category comparisons) or "> [!LINE]" (time series), use 2–8 quoted rows "Measure and unit | 42" with numeric signed decimals and a common unit. For "> [!PIE]" use 2–8 distinct, mutually exclusive, exhaustive rows "Category (%) | 42" totalling 100 within rounding tolerance. For "> [!MAP]" use 2–6 quoted "Concept | Related concept" pairs representing actual relationships. Attribute source, time period, unit and denominator where applicable in the surrounding text. Never invent figures, dates, categories or quotations. If evidence is insufficient, omit the visual. Use only these trusted Markdown conventions, not AI-authored HTML, styles, scripts or external assets.
When layout selection is enabled, choose the layout and order for this specific story. The site supplies the title, disclosure and sources. Use only allowed presentation blocks; include summary, hero, takeaways and body once, and contents or an exact body quotation as highlight only if useful. The article body may have as many or as few sections as its subject warrants within the editorial limits.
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

    /** Visible visual text only: SVG coordinates, HTML attributes and Markdown delimiters are not data. */
    private static function visualClaims(string $markdown): array
    {
        $visuals = [];
        preg_match_all('/^\s*>\s*\[!(STAT|BAR|LINE|PIE|MAP)\]\s*\R((?:[ \t]*>.*(?:\R|$))*)/m', $markdown, $blocks, PREG_SET_ORDER);
        foreach ($blocks as [, $kind, $body]) {
            // A percent column must match a percentage, not an unrelated raw count.
            $visuals[] = [$kind, preg_replace('/^(>[^\n]*%[^\n]*\|[ \t]*[-−+]?\d+(?:\.\d+)?)[ \t]*$/mu', '$1%', $body) ?? $body];
        }
        preg_match_all('~<svg\b.*?</svg>~is', $markdown, $charts);
        foreach ($charts[0] as $chart) {
            preg_match_all('~<text\b[^>]*>(.*?)</text>~is', $chart, $labels);
            $visuals[] = ['svg', html_entity_decode(strip_tags(implode(' ', $labels[1])))];
        }
        // Look only at real table cells in the safe reader HTML (not prose containing a pipe).
        if (str_contains($markdown, '|') || stripos($markdown, '<table') !== false) {
            preg_match_all('~<table\b[^>]*>(.*?)</table>~is', NewsletterReview::html($markdown), $tables);
            foreach ($tables[1] as $table) {
                $visuals[] = ['table', html_entity_decode(strip_tags(preg_replace('~</t[hd]>~i', ' ', $table) ?? $table))];
            }
        }

        return $visuals;
    }

    private static function numbers(string $text): array
    {
        // A sign attached to the number matters; the dash in a year range is not a sign.
        preg_match_all('/(?<![\pL\pN])[-−+]?(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)?(?:\s*%)?(?![\pL\pN])/u', $text, $matches);

        return array_map(static fn (string $n): string => ltrim(str_replace('−', '-', preg_replace('/[,\s]/', '', $n) ?? $n), '+'), $matches[0]);
    }

    /** An audit screen, not a semantic fact checker. Unmatched figures require editorial review. */
    public static function visualProblem(string $markdown, array $sources, string $policy): ?string
    {
        $visuals = self::visualClaims($markdown);
        if (! $visuals) {
            return null;
        }
        if ($policy === 'off') {
            return 'Visuals are switched off. Remove visual blocks and tables; keep the information in prose.';
        }
        $known = self::numbers(implode("\n", array_map(static fn (array $s): string => ($s['title'] ?? '').' '.($s['snippet'] ?? ''), $sources)));
        foreach ($visuals as [$type, $visible]) {
            // "Phase 1" and "Option 2" are identifiers, not quantified evidence. Keep signed
            // values, percentages and calendar years; the period of a measured claim matters.
            $labelled = preg_replace('/\b(?:step|phase|option|group|category|cohort|stage|level)\s+\d{1,2}\b(?![.%])/iu', '', $visible) ?? $visible;
            $claims = self::numbers($labelled);
            if ($policy === 'when_data' && ($type === 'MAP' || $claims === [])) {
                return 'Only visuals showing source-supported figures are enabled. Omit this qualitative visual.';
            }
            if ((in_array($type, ['STAT', 'BAR', 'LINE', 'PIE'], true) && ! $claims) || array_diff($claims, $known) !== []) {
                return 'A highlighted statistic, table or chart label does not match the supplied evidence. Remove it or cite a supported figure.';
            }
        }

        return null;
    }

    /** Retained for callers auditing numerical evidence independent of the chosen presentation policy. */
    public static function unsupportedStatistics(string $markdown, array $sources): bool
    {
        return self::visualProblem($markdown, $sources, 'always') !== null;
    }
}
