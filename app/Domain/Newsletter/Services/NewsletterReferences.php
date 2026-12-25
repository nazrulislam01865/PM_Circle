<?php

namespace App\Domain\Newsletter\Services;

/**
 * A fixed catalogue of recognised project/ERP/technology standards and bodies of knowledge the writer AI
 * may cite as background reading, chosen by key only -- never a free-text name or a URL -- so an article
 * (an evergreen guide especially, written with no news sources to attribute) can still close with real,
 * verifiable references instead of none at all or an invented one.
 */
final class NewsletterReferences
{
    /**
     * key => [label, publisher, url]. Adding an entry here is the only way a new reference becomes citable.
     * The url is the standard's own page at its publishing body, so a reader can open the real, verifiable
     * source -- the reference is never a free-text name or an invented link.
     */
    private const CATALOGUE = [
        'pmbok' => ['A Guide to the Project Management Body of Knowledge (PMBOK Guide)', 'Project Management Institute', 'https://www.pmi.org/standards/pmbok'],
        'pmi_standard_for_pm' => ['The Standard for Project Management', 'Project Management Institute', 'https://www.pmi.org/standards'],
        'pulse_of_the_profession' => ['Pulse of the Profession', 'Project Management Institute', 'https://www.pmi.org/learning/thought-leadership/pulse'],
        'prince2' => ['PRINCE2 (PRojects IN Controlled Environments)', 'AXELOS', 'https://www.axelos.com/certifications/prince2-project-management'],
        'iso_21502' => ['ISO 21502: Guidance on Project Management', 'International Organization for Standardization', 'https://www.iso.org/standard/74947.html'],
        'agile_manifesto' => ['The Manifesto for Agile Software Development', 'Agile Alliance', 'https://agilemanifesto.org/'],
        'scrum_guide' => ['The Scrum Guide', 'Ken Schwaber and Jeff Sutherland', 'https://scrumguides.org/'],
        'safe' => ['The Scaled Agile Framework (SAFe)', 'Scaled Agile, Inc.', 'https://scaledagileframework.com/'],
        'itil' => ['ITIL 4', 'AXELOS', 'https://www.axelos.com/certifications/itil-service-management'],
        'cobit' => ['COBIT', 'ISACA', 'https://www.isaca.org/resources/cobit'],
        'dmbok' => ['DAMA-DMBOK: Data Management Body of Knowledge', 'DAMA International', 'https://www.dama.org/cpages/body-of-knowledge'],
    ];

    public static function keys(): array
    {
        return array_keys(self::CATALOGUE);
    }

    /** [{key, label, publisher, url}], catalogue order, for showing the AI what it may choose from. */
    public static function options(): array
    {
        return array_map(static fn ($key, $entry) => ['key' => $key, 'label' => $entry[0], 'publisher' => $entry[1], 'url' => $entry[2]], array_keys(self::CATALOGUE), self::CATALOGUE);
    }

    public static function schema(): array
    {
        return ['type' => 'array', 'items' => ['type' => 'string', 'enum' => self::keys()]];
    }

    /** Known keys only, de-duplicated -- anything invented or mistyped is dropped, not shown. */
    public static function normalize(mixed $answer): array
    {
        if (! is_array($answer)) {
            return [];
        }

        return array_values(array_unique(array_filter($answer, static fn ($key) => is_string($key) && array_key_exists($key, self::CATALOGUE))));
    }

    /**
     * References are mandatory: the model is asked to choose, but a guess here -- a broadly
     * relevant catalogue entry, picked from the article's own category, never an empty list -- is the
     * backstop when it returns none or something unrecognised, so an article is never published without one.
     */
    public static function withFallback(array $keys, string $category): array
    {
        if ($keys !== []) {
            return $keys;
        }
        $category = mb_strtolower($category);
        $fallback = match (true) {
            str_contains($category, 'agile') || str_contains($category, 'scrum') => 'scrum_guide',
            str_contains($category, 'data') => 'dmbok',
            str_contains($category, 'it') || str_contains($category, 'service') => 'itil',
            str_contains($category, 'governance') || str_contains($category, 'pmo') || str_contains($category, 'portfolio') => 'pmi_standard_for_pm',
            default => 'pmbok',
        };

        return [$fallback];
    }

    /** [{key, label, publisher, url}] ready to render, in catalogue order for stable output. */
    public static function view(array $keys): array
    {
        $wanted = array_flip($keys);

        return array_values(array_filter(array_map(
            static fn ($key, $entry) => isset($wanted[$key]) ? ['key' => $key, 'label' => $entry[0], 'publisher' => $entry[1], 'url' => $entry[2]] : null,
            array_keys(self::CATALOGUE), self::CATALOGUE,
        )));
    }
}
