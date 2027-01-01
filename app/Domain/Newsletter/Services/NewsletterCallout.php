<?php

namespace App\Domain\Newsletter\Services;

/** Reader-owned visual accents; the writer supplies Markdown text, never a widget or icon URL. */
final class NewsletterCallout
{
    public const LABELS = ['TIP' => 'Practical tip', 'NOTE' => 'Context', 'CAUTION' => 'Watch out', 'STAT' => 'Evidence in numbers'];

    /** Longest title shown above a chart, diagram or list. */
    public const TITLE = 120;

    public const INSTRUCTIONS = <<<'PROMPT'
Reader presentation policy (supersedes any earlier fixed section count, template or mandatory visual pairing): choose sections, headings, block order and emphasis for the article's purpose and evidence. No heading quota. Preserve editorial scope, word range, published limits, sources and disclosure rules. Use specific topic tags, never the editorial fallback label Evergreen as a topic tag.
enrichment.visuals: "always" requires at least one meaningful IN-BODY visual in every article. Select the best visual form(s) for THIS topic; use more than one only if each adds different value, in context near the relevant paragraph. A cover image, table of contents, takeaway list or plain prose alone does not satisfy this setting. Do not routinely pair a table and a flowchart; adapt structure and form to the story.
If source data supports a meaningful number, comparison, trend or share, choose a stat highlight, bar graph, line graph or pie chart respectively. Use a GFM comparison table for precise attributes/trade-offs, a flow diagram for a real sequence of actions, a relationship map for actual dependencies, or a short structured checklist for practical advice. For an evergreen guide lacking source numbers, choose a qualitative comparison, procedure, relationship map or checklist rather than inventing statistics. "when_data" permits only visuals presenting figures actually supplied by selected sources; otherwise prose is fine. "off" omits all tables, charts, diagrams, structured visual lists and statistical highlights. Qualitative icon-led context, tips and cautions can additionally use Markdown blockquotes starting with "> [!NOTE]", "> [!TIP]" or "> [!CAUTION]" followed by quoted text.
Use these reader-owned Markdown conventions. Every value is supplied as text, not HTML or CSS, no external assets. For "> [!STAT]", give a quoted paragraph with one supported number in bold. For "> [!BAR]" (category comparisons) or "> [!LINE]" (time series), use 2–8 quoted rows "Measure and unit | 42" with numeric signed decimals and a common unit. For "> [!PIE]", use 2–8 distinct mutually exclusive exhaustive rows "Category (%) | 42" totalling 100 within rounding tolerance. For "> [!MAP]", use 2–6 quoted "Concept | Related concept" pairs for real relationships. For "> [!FLOW]", use 2–6 quoted single-line step names, each at most 32 characters, no row numbering or pipes, in actual process order. For "> [!CHECKLIST]", use 2–6 quoted single-line actionable points, each at most 100 characters, no row numbering or pipes. For a precise multi-attribute comparison use a Markdown table, keeping all entries concise. Put each visual in its own standalone block separated by blank lines. Never invent figures, dates, categories, cases or quotations. Attribute source, time period, unit and denominator when applicable. Use qualitative visuals when numerical evidence is insufficient; do not fabricate quantitative evidence or request extra evidence calls.
When layout selection is enabled, the AI owns the editorial arrangement for this story. The site supplies the title, byline, disclosure and sources. Include the article body exactly once; every other presentation block (summary, hero, takeaways, contents, highlight) is optional, can be omitted, and may be placed in any chosen order. Do not repeat a takeaway panel or opening summary if the article already does that work. Keep summary and takeaways in the output JSON as list/SEO/editor metadata even when not selected for display. A highlight must be an exact body quotation. Inside body_markdown, decide the number, names, order and structure of sections and visual blocks freely for the specific story; do not use a permanent section structure. This runtime rule supersedes earlier templates that mandate any other presentation blocks.
PROMPT;

    /**
     * AI often reads "quoted lines" as quotation marks and wraps every line of a visual in them, which readers then see.
     * Only a pair around a whole line is removed, so a real quotation inside a sentence stays.
     */
    public static function unquote(string $markdown): string
    {
        return preg_replace_callback('/^[ ]{0,3}>[ \t]*\[!(?:BAR|LINE|PIE|MAP|FLOW|CHECKLIST|OUTLINE|KEYPOINTS|PICTURE)\][^\r\n]*(?:\R|\z)(?:[ ]{0,3}>[^\r\n]*(?:\R|\z))*/mi',
            static fn (array $block): string => preg_replace('/^([ ]{0,3}>[ \t]*)(?:"([^"\r\n]*)"|“([^“”\r\n]*)”)[ \t]*(?=\r?$)/mu', '$1$2$3', $block[0]) ?? $block[0], $markdown) ?? $markdown;
    }

    public static function decorate(\DOMElement $root): void
    {
        foreach (iterator_to_array($root->getElementsByTagName('blockquote')) as $quote) {
            $paragraph = $quote->firstChild;
            if (! $paragraph instanceof \DOMElement || $paragraph->tagName !== 'p') {
                continue;
            }
            $text = $paragraph->textContent;
            // The rest of the marker line is an optional title.
            if (preg_match('/^\[!(BAR|LINE|PIE|MAP|FLOW|CHECKLIST|OUTLINE|KEYPOINTS)\][ \t]*([^\r\n]*)\R\s*/', $text, $visual)) {
                $title = mb_substr(trim($visual[2]), 0, self::TITLE);
                $body = substr($text, strlen($visual[0]));
                if (in_array($visual[1], ['FLOW', 'CHECKLIST', 'OUTLINE', 'KEYPOINTS'], true)) {
                    self::renderListVisual($quote, $visual[1], $body, $title);
                } else {
                    self::renderVisual($quote, $visual[1], $body, $title);
                }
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

    /** Trusted text-only process and qualitative visual lists. */
    private static function renderListVisual(\DOMElement $quote, string $kind, string $body, string $title = ''): void
    {
        $items = array_map('trim', preg_split('/\R/u', trim($body)) ?: []);
        $limit = $kind === 'FLOW' ? 60 : 100;
        if (count($items) < 2 || count($items) > 6 || count(array_unique($items)) !== count($items)) return;
        foreach ($items as $item) {
            if ($item === '' || mb_strlen($item) > $limit || str_contains($item, '|')) return;
        }
        $doc = $quote->ownerDocument;
        if ($kind === 'FLOW') {
            $figure = NewsletterFlowDiagram::render($doc, $items, max(array_map('mb_strlen', $items)) > NewsletterFlowDiagram::LABEL_LIMIT, $title ?: 'Process at a glance');
        } else {
            $figure = $doc->createElement('figure');
            $figure->setAttribute('class', 'newsletter-visual newsletter-visual-'.strtolower($kind));
            $caption = $doc->createElement('figcaption');
            $caption->appendChild($doc->createTextNode($title ?: match ($kind) {'CHECKLIST' => 'Practical checklist', 'KEYPOINTS' => 'Key points', default => 'Article roadmap'}));
            $figure->appendChild($caption);
            $list = $figure->appendChild($doc->createElement('ul'));
            foreach ($items as $item) {
                $li = $list->appendChild($doc->createElement('li'));
                $li->appendChild($doc->createTextNode($item));
            }
        }
        $quote->parentNode?->replaceChild($figure, $quote);
    }

    /** A marker alone or an empty/stripped SVG does not count as a visible body visual. */
    public static function hasRenderableVisual(string $markdown): bool
    {
        $html = NewsletterReview::html($markdown);
        return (bool) preg_match('~<figure class="(?:article-flow|newsletter-visual newsletter-visual-)~', $html)
            || (bool) preg_match('~<blockquote class="newsletter-callout newsletter-callout-stat"[^>]*>.*?<strong[^>]*>[^<]*\d~s', $html)
            || (bool) preg_match('~<table>.*?<tbody>.*?<td\b[^>]*>\s*(?:<[^>]+>\s*)*[^<\s].*?</table>~is', $html)
            || (bool) preg_match('~<svg\b[^>]*>(?=(?:(?!</svg>).)*<(?:rect|polyline|path|circle|line|polygon|ellipse)\b)(?=(?:(?!</svg>).)*<text\b[^>]*>\s*[^<\s]).*?</svg>~is', $html);
    }

    /** Missing visual only: rescue an otherwise valid article without another paid provider call.
     * The fallback is explicitly a roadmap or article key points; use existing text, never infer data.
     * Leave malformed/unsupported proposed visuals to validation/review instead of masking them.
     */
    public static function ensureVisual(array $draft, array $sources): ?string
    {
        $body = $draft['body_markdown'];
        if (self::hasRenderableVisual($body) || self::visualClaims($body)) return null;
        $html = NewsletterReview::html($body);
        preg_match_all('~<h2(?: id="[^"]+")?>(.*?)</h2>~s', $html, $headings);
        $clean = static function (array $values): array {
            $safe = [];
            foreach ($values as $raw) {
                if (! is_string($raw)) continue;
                $value = trim(preg_replace('/\s+/u', ' ', html_entity_decode(strip_tags($raw), ENT_QUOTES | ENT_HTML5, 'UTF-8')) ?? '');
                // Only exact, short, plain-text labels; reject markdown or links and avoid accidental syntax.
                if ($value !== '' && mb_strlen($value) <= 100 && ! preg_match('~[<>|\[\]\x60*_]|https?://|www\.~i', $value)) $safe[] = $value;
            }
            return array_slice(array_values(array_unique($safe)), 0, 6);
        };
        $labels = $clean($headings[1] ?? []);
        $kind = 'OUTLINE';
        // Only turn headings into a process diagram when the article itself uses
        // explicit step headings or a clear start-and-action sequence. Otherwise
        // a neutral roadmap avoids asserting a causal relation that isn't in the text.
        if (count($labels) >= 2 && max(array_map('mb_strlen', $labels)) <= 60
            && (count(array_filter($labels, static fn (string $label) => (bool) preg_match('/^step\s+\d+\b/i', $label))) === count($labels)
                || (preg_match('/^(?:start|first)\b/i', $labels[0]) && count(array_filter($labels, static fn (string $label) => (bool) preg_match('/^(?:start|first|define|identify|clarify|gather|sort|compare|evaluate|select|choose|turn|test|record|review|revisit|monitor|decide|act|validate|check|set|plan)\b/i', $label))) === count($labels)))) {
            $kind = 'FLOW';
        }
        if (count($labels) < 2) {
            $labels = $clean($draft['takeaways'] ?? []);
            // No claim of a process: existing takeaways are only key points.
            $kind = 'KEYPOINTS';
        }
        if (count($labels) < 2) return null;
        $block = '> [!'.$kind."]\n> ".implode("\n> ", array_map(static fn (string $label) => htmlspecialchars($label, ENT_NOQUOTES | ENT_SUBSTITUTE, 'UTF-8'), $labels));
        if (self::visualProblem($block, $sources, 'always') !== null || ! self::hasRenderableVisual($block)) return null;
        // Put the roadmap before the first section, or after a true introductory paragraph.
        if (preg_match('/^##[ \t]+/m', $body, $first, PREG_OFFSET_CAPTURE)) {
            $offset = $first[0][1];
            $candidate = rtrim(substr($body, 0, $offset))."\n\n".$block."\n\n".substr($body, $offset);
        } else {
            $split = strpos($body, "\n\n");
            $candidate = $split === false ? $body."\n\n".$block : substr($body, 0, $split)."\n\n".$block.substr($body, $split);
        }
        // A heading/paragraph inside a code fence is not an insertion point.
        // Verify the complete article, not just the standalone fallback block.
        if (self::hasRenderableVisual($candidate) && ! self::malformedVisuals($candidate)) return $candidate;
        $candidate = rtrim($body)."\n\n".$block;
        return self::hasRenderableVisual($candidate) && ! self::malformedVisuals($candidate) ? $candidate : null;
    }

    /** Detect a recognized marker which failed to render as its intended visual. */
    public static function malformedVisuals(string $markdown): bool
    {
        $html = NewsletterReview::html($markdown);
        return (bool) preg_match('~<blockquote(?:>[^<]*|[^>]*>\s*<p>\s*)\[!(?:STAT|BAR|LINE|PIE|MAP|FLOW|CHECKLIST|OUTLINE|KEYPOINTS)\]~i', $html)
            || (bool) preg_match('~<p>\s*&gt;\s*\[!(?:STAT|BAR|LINE|PIE|MAP|FLOW|CHECKLIST|OUTLINE|KEYPOINTS)\]~i', $html);
    }

    /** Use the supplied labels as text nodes and generate every visual element ourselves. */
    private static function renderVisual(\DOMElement $quote, string $kind, string $body, string $title = ''): void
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
        $caption->appendChild($doc->createTextNode($title ?: match ($kind) {'BAR' => 'Comparison', 'LINE' => 'Trend over time', 'PIE' => 'Share of the whole (%)', default => 'How the concepts connect'}));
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
        preg_match_all('/^\s*>\s*\[!(STAT|BAR|LINE|PIE|MAP|FLOW|CHECKLIST|OUTLINE|KEYPOINTS)\]([^\r\n]*)\R((?:[ \t]*>.*(?:\R|$))*)/m', $markdown, $blocks, PREG_SET_ORDER);
        foreach ($blocks as [, $kind, $title, $body]) {
            $body = '> '.trim($title)."\n".$body;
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
            if ($policy === 'when_data' && (in_array($type, ['MAP', 'FLOW', 'CHECKLIST', 'OUTLINE', 'KEYPOINTS'], true) || $claims === [])) {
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
