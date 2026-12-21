<?php

namespace App\Support\Admin;

/** Translate old defaults only on sections that predate the current editor.
 * Existing editorial customizations, feature ids, record filters and real destinations are retained. */
final class AiOverviewPresentation
{
    public static function normalizeStored(array $stored): array
    {
        if (empty($stored)) return $stored;
        $old = json_decode(file_get_contents(resource_path('js/data/explore-ai-legacy-values.json')), true, 512, JSON_THROW_ON_ERROR);
        $defaults = PublicPageContent::defaults('explore-ai');
        $current = $stored['_currentSections'] ?? [];
        if (is_array($stored['banner'] ?? null) && !isset($current['banner']) && !array_key_exists('showSecondary', $stored['banner'])) {
            $b = $stored['banner'];
            $stored['banner']['showSecondary'] = ($b['secondaryHref'] ?? $defaults['banner']['secondaryHref']) !== $defaults['banner']['secondaryHref']
                || ($b['secondaryLabel'] ?? $defaults['banner']['secondaryLabel']) !== $defaults['banner']['secondaryLabel'];
        }
        if (is_array($stored['cta'] ?? null) && !isset($current['cta']) && !array_key_exists('memberPrimaryHref', $stored['cta'])
            && isset($stored['cta']['primaryHref']) && $stored['cta']['primaryHref'] !== $old['cta']['primaryHref']) {
            $stored['cta']['memberPrimaryHref'] = $stored['cta']['primaryHref'];
        }
        foreach (['banner', 'features', 'cta', 'notes'] as $section) {
            if (isset($current[$section]) || !is_array($stored[$section] ?? null)) continue;
            foreach ($old[$section] as $key => $legacy) {
                if (($stored[$section][$key] ?? null) === $legacy) $stored[$section][$key] = $defaults[$section][$key];
            }
        }
        if (!isset($current['features']) && is_array($stored['features']['featureCards'] ?? null)) {
            $rows = array_column($defaults['features']['featureCards'], null, 'id');
            foreach ($stored['features']['featureCards'] as &$row) {
                if (!is_array($row) || !isset($old['cards'][$row['id'] ?? ''])) continue;
                foreach ($old['cards'][$row['id']] as $key => $legacy) {
                    if (($row[$key] ?? null) === $legacy) $row[$key] = $rows[$row['id']][$key];
                }
            }
            unset($row);
        }
        return $stored;
    }
}
