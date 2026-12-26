<?php

namespace App\Domain\Newsletter\Services;

/**
 * Allow-list sanitizer for the raw HTML a newsletter article body is permitted to
 * contain once {@see NewsletterReview::html()} stops stripping it outright: GFM
 * tables plus a small set of inline SVG elements, so the AI (or a manual editor) can
 * present statistics as a real chart/graph, not only prose.
 *
 * Everything not explicitly listed is removed, element and contents together. Parsing
 * is done in strict XML mode (not PHP's HTML parser) so SVG's camelCase names such as
 * `viewBox` and `linearGradient` survive -- the HTML parser would silently lowercase
 * them and break the chart. Serialization goes back through the HTML writer so a
 * childless element (e.g. an emptied <div>) is never self-closed the XML way, which
 * would otherwise swallow the following sibling markup in a browser.
 *
 * This is defense in depth over an AI feature whose own prompt already tells it
 * source material is untrusted data, not instructions: fails closed on anything that
 * does not parse as well-formed, namespace-free XML, so the caller can fall back to
 * the stricter "no raw HTML at all" behavior instead of ever publishing unsanitized
 * markup.
 */
final class NewsletterArticleSanitizer
{
    /** tag => allowed attribute names. A tag absent here is removed along with its contents. */
    private const ALLOWED = [
        'p' => [], 'br' => [], 'hr' => [],
        'h2' => [], 'h3' => [], 'h4' => [],
        'strong' => [], 'em' => [], 'del' => [], 'code' => [], 'pre' => [],
        'ul' => [], 'ol' => [], 'li' => [],
        'input' => ['type', 'checked', 'disabled'],
        'blockquote' => [],
        'a' => ['href', 'title'],
        'table' => [], 'thead' => [], 'tbody' => [], 'tr' => [],
        'th' => ['align'], 'td' => ['align'],
        'span' => ['class'], 'div' => ['class'],
        // Inline SVG charts/graphs: presentation-only attributes. Nothing here loads
        // an external resource, runs script, or reads page/parent styles.
        'svg' => ['viewBox', 'width', 'height', 'preserveAspectRatio', 'role', 'aria-hidden', 'aria-label', 'class'],
        'g' => ['transform', 'class', 'aria-hidden'],
        'path' => ['d', 'fill', 'stroke', 'stroke-width', 'stroke-linecap', 'stroke-linejoin', 'fill-opacity', 'stroke-opacity', 'opacity', 'transform', 'class'],
        'circle' => ['cx', 'cy', 'r', 'fill', 'stroke', 'stroke-width', 'opacity', 'class'],
        'ellipse' => ['cx', 'cy', 'rx', 'ry', 'fill', 'stroke', 'stroke-width', 'opacity', 'class'],
        'line' => ['x1', 'y1', 'x2', 'y2', 'stroke', 'stroke-width', 'stroke-linecap', 'opacity', 'class'],
        'polyline' => ['points', 'fill', 'stroke', 'stroke-width', 'opacity', 'class'],
        'polygon' => ['points', 'fill', 'stroke', 'stroke-width', 'opacity', 'class'],
        'rect' => ['x', 'y', 'width', 'height', 'rx', 'ry', 'fill', 'stroke', 'stroke-width', 'opacity', 'class'],
        'text' => ['x', 'y', 'dx', 'dy', 'text-anchor', 'dominant-baseline', 'font-size', 'font-weight', 'fill', 'class'],
        'tspan' => ['x', 'y', 'dx', 'dy', 'class'],
        'defs' => [],
        'linearGradient' => ['id', 'x1', 'y1', 'x2', 'y2', 'gradientUnits', 'gradientTransform'],
        'radialGradient' => ['id', 'cx', 'cy', 'r', 'fx', 'fy', 'gradientUnits'],
        'stop' => ['offset', 'stop-color', 'stop-opacity'],
    ];

    /** Schemes allowed on href/src. A relative or fragment reference (no scheme) is always allowed. */
    private const SAFE_SCHEMES = ['http', 'https', 'mailto'];

    /** Never survives, even on an otherwise-allowed tag: event handlers, inline styles, and foreign-resource refs. */
    private const ALWAYS_BLOCKED = '/^on|^style$|^xlink:|^xmlns/i';

    /**
     * Sanitize an HTML fragment down to the allow-list above.
     * Returns null when the fragment cannot be parsed safely; the caller should then
     * fall back to a stricter render instead of publishing anything unsanitized.
     */
    public static function clean(string $html): ?string
    {
        if (trim($html) === '') {
            return $html;
        }
        // A DOCTYPE/ENTITY/CDATA has no legitimate place in an article body; reject
        // outright rather than let libxml near it.
        if (preg_match('/<!doctype|<!entity|<!\[cdata\[/i', $html)) {
            return null;
        }

        $previousState = libxml_use_internal_errors(true);
        $dom = new \DOMDocument();
        $loaded = $dom->loadXML('<x>'.self::normalizeBooleanAttributes($html).'</x>', LIBXML_NONET | LIBXML_NOBLANKS);
        $errors = libxml_get_errors();
        libxml_clear_errors();
        libxml_use_internal_errors($previousState);
        if (! $loaded || $errors !== []) {
            return null;
        }

        $root = $dom->documentElement;
        if ($root === null) {
            return null;
        }
        self::sanitizeChildren($root);
        // Only sanitized markup is read, and the list is built from text nodes, so this adds nothing unsafe.
        NewsletterFlowDiagram::replaceAll($root);
        NewsletterCallout::decorate($root);

        $out = '';
        foreach (iterator_to_array($root->childNodes) as $child) {
            $out .= $dom->saveHTML($child);
        }

        return $out;
    }

    /**
     * CommonMark\'s GFM task-list renderer emits `<input type="checkbox" checked="" disabled="">`
     * (see HtmlElement::__toString(), which special-cases "input" to close with `>` rather than
     * `/>`) -- valid HTML5 void-element syntax, but not well-formed on its own as XML. It can also
     * emit a bare `checked`/`disabled` with no `=` at all when built by hand elsewhere. Both are
     * normalized here, scoped to inside `<input ...>` tags only, so surrounding article prose is
     * never touched.
     */
    private static function normalizeBooleanAttributes(string $html): string
    {
        return preg_replace_callback('/<input\b[^>]*>/i', static function (array $match): string {
            $tag = preg_replace('/\b(checked|disabled)\b(?!\s*=)/', '$1="$1"', $match[0]) ?? $match[0];
            if (! preg_match('/\/\s*>$/', $tag)) {
                $tag = preg_replace('/>$/', '/>', $tag) ?? $tag;
            }

            return $tag;
        }, $html) ?? $html;
    }

    private static function sanitizeChildren(\DOMNode $parent): void
    {
        foreach (iterator_to_array($parent->childNodes) as $node) {
            if ($node instanceof \DOMText) {
                continue;
            }
            if (! $node instanceof \DOMElement) {
                // Comments, processing instructions, etc.: no legitimate reason to keep them.
                $parent->removeChild($node);

                continue;
            }
            if (! array_key_exists($node->tagName, self::ALLOWED)) {
                $parent->removeChild($node);

                continue;
            }
            self::sanitizeAttributes($node, self::ALLOWED[$node->tagName]);
            self::sanitizeChildren($node);
        }
    }

    /** @param string[] $allowed */
    private static function sanitizeAttributes(\DOMElement $node, array $allowed): void
    {
        foreach (iterator_to_array($node->attributes) as $attribute) {
            $name = $attribute->nodeName;
            if (preg_match(self::ALWAYS_BLOCKED, $name) === 1 || ! in_array($name, $allowed, true)) {
                $node->removeAttribute($name);

                continue;
            }
            if (in_array($name, ['href', 'src'], true) && ! self::safeUrl($attribute->nodeValue)) {
                $node->removeAttribute($name);
            }
            // `fill`/`stroke` may reference a paint server via `url(#id)`; only a same-document
            // fragment is allowed; anything else (an external URL) would make the browser fetch it.
            if (in_array($name, ['fill', 'stroke'], true) && ! self::safePaint($attribute->nodeValue)) {
                $node->removeAttribute($name);
            }
        }
        if ($node->tagName === 'input') {
            // Article task lists are display-only, never an interactive credential form.
            $node->setAttribute('type', 'checkbox');
            $node->setAttribute('disabled', 'disabled');
        }
        if ($node->tagName === 'a' && $node->hasAttribute('href')) {
            $node->setAttribute('rel', 'noopener noreferrer nofollow');
            $node->setAttribute('target', '_blank');
        }
    }

    /** `url(#fragment)` (a local paint-server reference) or a plain color/keyword; never `url(http...)`. */
    private static function safePaint(string $value): bool
    {
        $value = trim($value);
        if (! str_starts_with(strtolower($value), 'url(')) {
            return true;
        }

        return (bool) preg_match('/^url\(\s*([\'"]?)#[A-Za-z_][A-Za-z0-9_.:-]*\\1\s*\)$/iD', $value);
    }

    private static function safeUrl(string $value): bool
    {
        if (preg_match('/[\x00-\x20\x7f\\\\]/', $value) || str_starts_with($value, '//')) {
            return false;
        }
        $value = trim($value);
        if ($value === '' || $value[0] === '#' || $value[0] === '/') {
            return true;
        }
        $scheme = parse_url($value, PHP_URL_SCHEME);

        return $scheme === null || in_array(strtolower($scheme), self::SAFE_SCHEMES, true);
    }
}
