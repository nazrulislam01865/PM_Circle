<?php

namespace App\Support\Legal;

use App\Support\Admin\PublicPageContent;

/** Public chrome is editable, but the published policy and its revision remain authoritative. */
final class PublicPolicyFrame
{
    public static function for(?string $document = null): array
    {
        $sections = PublicPageContent::load('policy-centre');
        $labels = [];
        foreach (['terms', 'privacy', 'refunds', 'browser-data', 'payment-help', 'support'] as $key) {
            $labels[$key] = $sections[$key]['title'];
        }

        $documentSection = $document ? ($sections[$document] ?? []) : [];

        return [
            'labels' => $labels,
            'navigation' => $sections['navigation'],
            'documentImage' => $documentSection['documentImage'] ?? null,
            'documentImageAlt' => $documentSection['documentImageAlt'] ?? '',
        ];
    }
}
