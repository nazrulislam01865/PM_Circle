<?php

namespace App\Domain\Newsletter\Services;

/**
 * A step flow that the writer drew as inline SVG -- labelled boxes in one row or one column, joined by connector
 * lines -- is shown as an ordered list instead. SVG text is sized with the drawing, so once the drawing was scaled to
 * the reading column its labels outgrew their boxes, the next box covered them and the connectors crossed them. A list
 * wraps every label, keeps the connectors in the gaps and stacks on a narrow screen.
 *
 * Only a drawing read with certainty is converted: numeric labels (a chart), text outside a box, circles, transforms
 * or a layout other than one row or one column keep the original SVG. Stored articles are converted when rendered,
 * so they need no migration.
 */
final class NewsletterFlowDiagram
{
    public const CLASS_NAME = 'article-flow';

    /** Longer than this, a label is a sentence rather than the name of a step. */
    public const LABEL_LIMIT = 32;

    private const MAX_STEPS = 8;

    /** Replace every convertible SVG below $root (already sanitized) with its list. */
    public static function replaceAll(\DOMElement $root): void
    {
        foreach (iterator_to_array($root->getElementsByTagName('svg')) as $svg) {
            $flow = self::read($svg);
            if ($flow === null || ! $svg->parentNode instanceof \DOMNode) {
                continue;
            }
            $figure = self::render($svg->ownerDocument, $flow['steps'], $flow['column'], trim($svg->getAttribute('aria-label')));
            $parent = $svg->parentNode;
            // A list cannot sit inside a paragraph; replace a paragraph that only held the drawing.
            if ($parent instanceof \DOMElement && $parent->tagName === 'p' && trim($parent->textContent) === trim($svg->textContent) && $parent->getElementsByTagName('*')->length === $svg->getElementsByTagName('*')->length + 1) {
                $parent->parentNode?->replaceChild($figure, $parent);

                continue;
            }
            $parent->replaceChild($figure, $svg);
        }
    }

    /** True when a body's step flow has a label too long to read as a step name, so the writer can shorten it. */
    public static function hasLongLabel(string $markdown): bool
    {
        preg_match_all('~<svg\b.*?</svg>~is', $markdown, $matches);
        foreach ($matches[0] as $markup) {
            $previous = libxml_use_internal_errors(true);
            $dom = new \DOMDocument;
            $loaded = $dom->loadXML($markup, LIBXML_NONET);
            libxml_clear_errors();
            libxml_use_internal_errors($previous);
            $flow = $loaded && $dom->documentElement ? self::read($dom->documentElement) : null;
            foreach ($flow['steps'] ?? [] as $label) {
                if (mb_strlen($label) > self::LABEL_LIMIT) {
                    return true;
                }
            }
        }

        return false;
    }

    /** @return array{steps: list<string>, column: bool}|null the labels in reading order, or null when this is not a simple step flow. */
    public static function read(\DOMElement $svg): ?array
    {
        /** @var list<array{x: float, y: float, width: float, height: float}> $boxes */
        $boxes = [];
        /** @var list<array{x: float, y: float, label: string}> $texts */
        $texts = [];
        $connectors = 0;
        foreach ($svg->getElementsByTagName('*') as $node) {
            switch ($node->tagName) {
                case 'rect':
                    $x = self::number($node, 'x');
                    $y = self::number($node, 'y');
                    $width = self::number($node, 'width', false);
                    $height = self::number($node, 'height', false);
                    if ($x === null || $y === null || ! $width || ! $height || $width < 0 || $height < 0) {
                        return null;
                    }
                    $boxes[] = ['x' => $x, 'y' => $y, 'width' => $width, 'height' => $height];
                    break;
                case 'text':
                    $x = self::number($node, 'x');
                    $y = self::number($node, 'y');
                    $label = trim(preg_replace('/\s+/u', ' ', $node->textContent) ?? '');
                    if ($x === null || $y === null) {
                        return null;
                    }
                    if ($label !== '') {
                        $texts[] = ['x' => $x, 'y' => $y, 'label' => $label];
                    }
                    break;
                case 'line': case 'polyline': case 'polygon': case 'path':
                    $connectors++;
                    break;
                case 'g':
                    if ($node->hasAttribute('transform')) {
                        return null;
                    }
                    break;
                case 'tspan': case 'defs': case 'linearGradient': case 'radialGradient': case 'stop':
                    break;
                default:
                    return null;
            }
        }
        // A panel drawn behind the whole diagram is background, not a step.
        $boxes = array_values(array_filter($boxes, static function (array $outer) use ($boxes): bool {
            $inside = array_filter($boxes, static fn (array $inner): bool => $inner !== $outer && self::contains($outer, $inner['x'] + $inner['width'] / 2, $inner['y'] + $inner['height'] / 2));

            return count($inside) < 2;
        }));
        $count = count($boxes);
        if ($count < 2 || $count > self::MAX_STEPS || $connectors < $count - 1) {
            return null;
        }
        $labels = array_fill(0, $count, []);
        usort($texts, static fn (array $a, array $b): int => $a['y'] <=> $b['y']);
        foreach ($texts as $text) {
            $smallest = null;
            foreach ($boxes as $index => $box) {
                if (self::contains($box, $text['x'], $text['y']) && ($smallest === null || $boxes[$smallest]['width'] * $boxes[$smallest]['height'] > $box['width'] * $box['height'])) {
                    $smallest = $index;
                }
            }
            // Text outside every box (an axis, a caption) or a number means this is not a plain step flow.
            if ($smallest === null || ! preg_match('/\p{L}/u', $text['label'])) {
                return null;
            }
            $labels[$smallest][] = $text['label'];
        }
        if (in_array([], $labels, true)) {
            return null;
        }
        $heights = array_column($boxes, 'height');
        $widths = array_column($boxes, 'width');
        $across = array_map(static fn (array $box): float => $box['x'] + $box['width'] / 2, $boxes);
        $down = array_map(static fn (array $box): float => $box['y'] + $box['height'] / 2, $boxes);
        $row = max($down) - min($down) <= min($heights) / 2 && max($heights) <= 2 * min($heights);
        $column = ! $row && max($across) - min($across) <= min($widths) / 2;
        if (! $row && ! $column) {
            return null;
        }
        $order = $row ? $across : $down;
        asort($order);

        return ['steps' => array_map(static fn (int $index): string => implode(' ', $labels[$index]), array_keys($order)), 'column' => $column];
    }

    /** @param list<string> $steps */
    private static function render(\DOMDocument $dom, array $steps, bool $column, string $label): \DOMElement
    {
        $figure = $dom->createElement('figure');
        $figure->setAttribute('class', self::CLASS_NAME.' is-steps-'.count($steps).($column ? ' is-column' : ''));
        $list = $figure->appendChild($dom->createElement('ol'));
        if ($label !== '') {
            $list->setAttribute('aria-label', $label);
        }
        foreach ($steps as $step) {
            $list->appendChild($dom->createElement('li'))->appendChild($dom->createElement('span'))->appendChild($dom->createTextNode($step));
        }

        return $figure;
    }

    /** A plain user-space number; a missing x or y is 0, as in SVG. Units, percentages and lists are not read. */
    private static function number(\DOMElement $node, string $name, bool $zeroWhenMissing = true): ?float
    {
        $value = trim($node->getAttribute($name));
        if ($value === '' && $zeroWhenMissing) {
            return 0.0;
        }

        return is_numeric($value) ? (float) $value : null;
    }

    /** @param array{x: float, y: float, width: float, height: float} $box */
    private static function contains(array $box, float $x, float $y): bool
    {
        return $x >= $box['x'] - 1 && $x <= $box['x'] + $box['width'] + 1 && $y >= $box['y'] - 1 && $y <= $box['y'] + $box['height'] + 1;
    }
}
