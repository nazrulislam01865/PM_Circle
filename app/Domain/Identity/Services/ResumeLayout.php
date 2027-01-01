<?php

namespace App\Domain\Identity\Services;

use App\Models\Profile;
use App\Models\User;
use Illuminate\Validation\Rule;

/**
 * How long and how tight a member's résumé is. The same numbers drive the preview (resumeLayout.ts), the PDF and Word.
 * Body text is always 10pt, so no setting can make a résumé hard to read.
 */
final class ResumeLayout
{
    /** "pages" is the page goal; 0 means no limit. */
    public const DEFAULTS = ['pages' => 2, 'spacing' => 'normal', 'headings' => 'medium', 'margins' => 'normal', 'order' => [], 'columns' => []];
    /** Parts of the résumé a member can move. Name and contacts always stay at the top. */
    public const MOVABLE = ['summary', 'education', 'experience', 'research', 'projects', 'skills', 'achievements', 'interests', 'languages', 'certifications', 'publications', 'competitions', 'leadership', 'references', 'additional'];
    public const PAGES = [1, 2, 3, 0];
    /** Gap multiplier and line height. */
    public const SPACING = ['relaxed' => [1.0, 1.35], 'normal' => [0.7, 1.25], 'compact' => [0.45, 1.18], 'tight' => [0.15, 1.08]];
    /** Point sizes: name, section title, entry title. */
    public const HEADINGS = ['large' => [22.0, 16.0, 12.0], 'medium' => [18.0, 13.0, 11.0], 'small' => [16.0, 12.0, 10.5]];
    /** Side, top and bottom page margins in millimetres. */
    public const MARGINS = ['wide' => [16.0, 9.0, 16.0], 'normal' => [12.0, 7.0, 15.0], 'narrow' => [8.0, 6.0, 11.0]];

    /** Sidebar candidates in order, with about how many characters fit on a line of each column and lines on a page. */
    public const SIDEBAR = ['skills', 'languages', 'certifications', 'achievements', 'interests', 'education'];
    private const SIDE_WIDTH = 34;
    private const MAIN_WIDTH = 74;
    private const PAGE_LINES = 50;

    public static function rules(string $key = 'layout', string $presence = 'sometimes'): array
    {
        return [
            $key => [$presence, 'array:pages,spacing,headings,margins,order,columns'],
            $key.'.order' => ['sometimes', 'array', 'max:'.count(self::MOVABLE)],
            $key.'.order.*' => ['string', 'distinct', Rule::in(self::MOVABLE)],
            $key.'.columns' => ['sometimes', 'array:'.implode(',', self::MOVABLE)],
            $key.'.columns.*' => ['string', Rule::in(['side', 'main'])],
            $key.'.pages' => ['sometimes', 'integer', Rule::in(self::PAGES)],
            $key.'.spacing' => ['sometimes', 'string', Rule::in(array_keys(self::SPACING))],
            $key.'.headings' => ['sometimes', 'string', Rule::in(array_keys(self::HEADINGS))],
            $key.'.margins' => ['sometimes', 'string', Rule::in(array_keys(self::MARGINS))],
        ];
    }

    /** Any missing or unknown value falls back to its default. */
    public static function normalize(mixed $layout): array
    {
        $layout = is_array($layout) ? $layout : [];
        $pages = $layout['pages'] ?? null;
        $pick = fn (string $key, array $options) => is_string($layout[$key] ?? null) && isset($options[$layout[$key]]) ? $layout[$key] : self::DEFAULTS[$key];

        return [
            'pages' => is_numeric($pages) && in_array((int) $pages, self::PAGES, true) ? (int) $pages : self::DEFAULTS['pages'],
            'spacing' => $pick('spacing', self::SPACING),
            'headings' => $pick('headings', self::HEADINGS),
            'margins' => $pick('margins', self::MARGINS),
            'order' => array_values(array_unique(array_filter((array) ($layout['order'] ?? []), fn ($id) => in_array($id, self::MOVABLE, true)))),
            'columns' => array_filter((array) ($layout['columns'] ?? []), fn ($side, $id) => in_array($id, self::MOVABLE, true) && in_array($side, ['side', 'main'], true), ARRAY_FILTER_USE_BOTH),
        ];
    }

    /** @return array{gap: float, line: float, name: float, section: float, entry: float, side: float, top: float, bottom: float} */
    public static function metrics(mixed $layout): array
    {
        $layout = self::normalize($layout);
        [$gap, $line] = self::SPACING[$layout['spacing']];
        [$name, $section, $entry] = self::HEADINGS[$layout['headings']];
        [$side, $top, $bottom] = self::MARGINS[$layout['margins']];

        return compact('gap', 'line', 'name', 'section', 'entry', 'side', 'top', 'bottom');
    }

    /** Whether a section's entries are short enough to sit two across. Mirrors pairsEntries() in resumeLayout.ts. */
    public static function pairsEntries(string $section, array $rows): bool
    {
        if (in_array($section, ['references', 'certifications'], true)) return true;
        if (! in_array($section, ['competitions', 'leadership'], true) || count($rows) < 2) return false;
        foreach ($rows as $row) {
            if (trim((string) ($row['description'] ?? '')) !== '' || mb_strlen(($row['title'] ?? '').($row['period'] ?? '')) > 56) return false;
        }

        return true;
    }

    /**
     * Sections for the narrow column of the sidebar layout. Short lists go first, and a section only joins while the
     * column stays shorter than the main one, so neither runs on alone over a mostly empty page.
     * Mirrors sidebarSections() in resumeLayout.ts.
     */
    public static function sidebarSections(array $fields, array $document, array $sections): array
    {
        $lines = function (mixed $text, int $width): int {
            $total = 0;
            foreach (preg_split('/\R/u', (string) $text) ?: [] as $line) $total += (int) ceil(mb_strlen(trim($line)) / $width);

            return $total;
        };
        $size = function (string $section, int $width) use ($document, $lines): int {
            $total = 0;
            foreach ($document[$section] ?? [] as $row) foreach ($row as $value) $total += $lines($value, $width);

            return $total ? $total + 2 : 0;
        };
        $side = 8;
        $main = $lines($fields['summary'] ?? '', self::MAIN_WIDTH) + 2;
        foreach ($sections as $section) $main += $size($section, self::MAIN_WIDTH);
        $chosen = [];
        foreach (self::SIDEBAR as $section) {
            if (! in_array($section, $sections, true) || ! $narrow = $size($section, self::SIDE_WIDTH)) continue;
            $rest = $main - $size($section, self::MAIN_WIDTH);
            if ($section !== 'skills' && $side + $narrow > max($rest, self::PAGE_LINES)) continue;
            $chosen[] = $section;
            $side += $narrow;
            $main = $rest;
        }

        return $chosen;
    }

    /**
     * The order of the résumé's parts and which of them sit in the side column, after the member's own choices.
     * A part they never moved stays beside its usual neighbour. Mirrors arrangeResume() in resumeLayout.ts.
     *
     * @return array{order: list<string>, side: list<string>}
     */
    public static function arrange(array $fields, array $document, array $sections, mixed $layout, bool $twoColumns): array
    {
        $layout = self::normalize($layout);
        $base = ['summary', ...$sections];
        $order = array_values(array_intersect($layout['order'], $base));
        foreach ($base as $index => $id) {
            if (in_array($id, $order, true)) continue;
            $after = $index ? array_search($base[$index - 1], $order, true) : false;
            array_splice($order, $after === false ? 0 : $after + 1, 0, [$id]);
        }
        $side = $twoColumns ? self::sidebarSections($fields, $document, $sections) : [];
        if ($twoColumns) {
            foreach ($layout['columns'] as $id => $column) {
                $side = array_values(array_diff($side, [$id]));
                if ($column === 'side') $side[] = $id;
            }
        }

        return compact('order', 'side');
    }

    public static function forUser(User $user): array
    {
        return self::normalize($user->profile?->editor_details['resume_layout'] ?? null);
    }

    /** A private preference. It changes no profile content and no visibility. */
    public static function saveFor(User $user, array $layout): array
    {
        $layout = self::normalize($layout);
        \Illuminate\Support\Facades\DB::transaction(function () use ($user, $layout): void {
            $profile = Profile::query()->where('user_id', $user->id)->lockForUpdate()->first();
            if (! $profile) {
                $profile = new Profile();
                $profile->user_id = $user->id;
                $profile->visibility = 'members_only';
            }
            $profile->editor_details = [...($profile->editor_details ?? []), 'resume_layout' => $layout];
            $profile->save();
            $user->setRelation('profile', $profile);
        });

        return $layout;
    }
}
