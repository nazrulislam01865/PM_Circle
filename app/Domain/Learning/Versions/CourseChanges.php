<?php

namespace App\Domain\Learning\Versions;

use Illuminate\Support\Str;

/**
 * Compares two states of a course, lesson by lesson and section by section.
 *
 * A lesson is "new", "updated" (rewritten enough for learners to read it again), "small" (spelling and other small
 * fixes), "pictures" (only pictures changed), "removed" or "same". Learners get badges for the first two only.
 */
final class CourseChanges
{
    private const TEXT_LIMIT = 6000;

    private const FIELDS = [
        'title' => 'Course title', 'summary' => 'Short summary', 'overview' => 'Overview', 'category' => 'Category', 'level' => 'Level',
        'minutes' => 'Course length in minutes', 'access_tier' => 'Access plan', 'objectives' => 'Learning goals', 'cover_path' => 'Course cover', 'outline' => 'Modules',
    ];

    private const PRESENTATION = ['faq' => 'Course questions and answers', 'course_note' => 'Course note', 'audience' => 'Who the course is for', 'tags' => 'Tags',
        'practice_examples' => 'Practice examples', 'language' => 'Language', 'type' => 'Course type', 'provider_name' => 'Provider', 'provider_description' => 'About the provider', 'source_attribution' => 'Sources'];

    /**
     * @param  array<string, mixed>  $before  CourseVersions::state() shape
     * @param  array<string, mixed>  $after
     * @return array{fields: list<array<string, mixed>>, lessons: list<array<string, mixed>>, counts: array<string, int>, total: int, major: bool}
     */
    public static function between(array $before, array $after): array
    {
        $fields = [];
        foreach (self::FIELDS as $key => $label) {
            self::field($fields, $key, $label, $key === 'outline' ? self::modules($before) : $before[$key] ?? null, $key === 'outline' ? self::modules($after) : $after[$key] ?? null);
        }
        foreach (self::PRESENTATION as $key => $label) {
            self::field($fields, $key, $label, $before['presentation'][$key] ?? null, $after['presentation'][$key] ?? null);
        }
        $old = array_values($before['lessons'] ?? []);
        $new = array_values($after['lessons'] ?? []);
        $pairs = self::pairs($old, $new);
        $matched = array_values(array_filter($pairs, fn (?int $index): bool => $index !== null));
        // A lesson has moved when it no longer follows the lessons that were before it.
        $stay = self::longestRun($matched);
        $lessons = [];
        foreach ($new as $index => $lesson) {
            $from = $pairs[$index] ?? null;
            $entry = $from === null
                ? ['kind' => 'new', 'parts' => [], 'newSections' => array_values(array_filter(array_column(self::sections($lesson), 'heading'))), 'updatedSections' => []]
                : self::lesson($old[$from], $lesson, self::checks($before, $old[$from]), self::checks($after, $lesson));
            $lessons[] = ['uid' => $lesson['uid'] ?? null, 'title' => (string) ($lesson['title'] ?? ''), 'section' => (string) ($lesson['section_title'] ?? ''),
                'position' => $index + 1, 'moved' => $from !== null && ! in_array($from, $stay, true), ...$entry];
        }
        foreach (array_diff(array_keys($old), $matched) as $index) {
            $lessons[] = ['uid' => $old[$index]['uid'] ?? null, 'title' => (string) ($old[$index]['title'] ?? ''), 'section' => (string) ($old[$index]['section_title'] ?? ''),
                'position' => null, 'moved' => false, 'kind' => 'removed', 'parts' => [], 'newSections' => [], 'updatedSections' => []];
        }
        $counts = ['new' => 0, 'updated' => 0, 'small' => 0, 'pictures' => 0, 'removed' => 0, 'moved' => 0];
        foreach ($lessons as $lesson) {
            if (isset($counts[$lesson['kind']])) $counts[$lesson['kind']]++;
            if ($lesson['moved']) $counts['moved']++;
        }

        return ['fields' => $fields, 'lessons' => $lessons, 'counts' => $counts,
            'total' => count($fields) + count(array_filter($lessons, fn (array $lesson): bool => $lesson['kind'] !== 'same' || $lesson['moved'])),
            'major' => $counts['new'] > 0 || $counts['updated'] > 0];
    }

    /**
     * Which lesson of the new list comes from which lesson of the old one: by uid, and by title for older lessons without one.
     *
     * @return array<int, int|null> old index by new index
     */
    public static function pairs(array $old, array $new): array
    {
        $byUid = [];
        $byTitle = [];
        foreach ($old as $index => $lesson) {
            if (! empty($lesson['uid'])) $byUid[$lesson['uid']] = $index;
            else $byTitle[mb_strtolower(trim((string) ($lesson['title'] ?? '')))][] = $index;
        }
        $pairs = [];
        foreach ($new as $index => $lesson) {
            $pairs[$index] = ! empty($lesson['uid']) && isset($byUid[$lesson['uid']]) ? $byUid[$lesson['uid']] : null;
        }
        foreach ($new as $index => $lesson) {
            $title = mb_strtolower(trim((string) ($lesson['title'] ?? '')));
            if ($pairs[$index] === null && ! empty($byTitle[$title])) $pairs[$index] = array_shift($byTitle[$title]);
        }

        return $pairs;
    }

    /** The parts of a stored change list that learner pages and lists need. No lesson text. */
    public static function compact(array $changes): array
    {
        return [
            'counts' => $changes['counts'], 'total' => $changes['total'], 'fields' => array_column($changes['fields'], 'label'),
            'lessons' => array_values(array_map(fn (array $lesson): array => array_intersect_key($lesson, array_flip(['uid', 'title', 'position', 'kind', 'moved', 'newSections', 'updatedSections'])),
                array_filter($changes['lessons'], fn (array $lesson): bool => $lesson['kind'] !== 'same' || $lesson['moved']))),
        ];
    }

    private static function lesson(array $old, array $new, array $oldChecks, array $newChecks): array
    {
        $parts = [];
        $newSections = [];
        $updatedSections = [];
        $add = function (string $label, mixed $before, mixed $after) use (&$parts): string {
            $kind = self::compare($before, $after);
            if ($kind !== 'same') {
                $parts[] = ['label' => $label, 'kind' => $kind, 'before' => self::show($before), 'after' => self::show($after)];
            }

            return $kind;
        };
        $add('Lesson title', $old['title'] ?? '', $new['title'] ?? '');
        $add('Learning outcome', $old['learning_outcome'] ?? '', $new['learning_outcome'] ?? '');
        $before = self::sections($old);
        $used = [];
        foreach (self::sections($new) as $index => $section) {
            $match = self::section($before, $section, $index, $used);
            if ($match !== null) $used[] = $match;
            $kind = $add('Reading: '.($section['heading'] !== '' ? $section['heading'] : 'main text'), $match === null ? '' : self::sectionText($before[$match], $section), $match === null ? $section['body'] : self::sectionText($section, $before[$match]));
            if ($kind === 'new') $newSections[] = $section['heading'];
            if ($kind === 'updated') $updatedSections[] = $section['heading'];
        }
        foreach ($before as $index => $section) {
            if (! in_array($index, $used, true)) $add('Reading: '.($section['heading'] !== '' ? $section['heading'] : 'main text'), $section['body'], '');
        }
        foreach (['reading_heading' => 'Reading heading', 'example' => 'Example', 'when_to_apply' => 'When to apply', 'application' => 'Practice', 'references' => 'References', 'video_url' => 'Video'] as $key => $label) {
            $add($label, $old[$key] ?? '', $new[$key] ?? '');
        }
        $add('Key takeaways', self::takeaways($old), self::takeaways($new));
        foreach (['cue_cards' => 'Cue cards', 'practice_scenario' => 'Practice scenario', 'glossary' => 'Glossary', 'faq' => 'Questions and answers'] as $key => $label) {
            $add($label, self::flat($old[$key] ?? null), self::flat($new[$key] ?? null));
        }
        $add('Knowledge check', self::flat($oldChecks), self::flat($newChecks));
        if (($old['image_path'] ?? $old['image_url'] ?? null) !== ($new['image_path'] ?? $new['image_url'] ?? null)) {
            $parts[] = ['label' => 'Lesson picture', 'kind' => 'pictures', 'before' => '', 'after' => ''];
        }
        $kinds = array_column($parts, 'kind');

        return [
            'kind' => array_intersect(['new', 'updated', 'removed'], $kinds) ? 'updated' : (in_array('small', $kinds, true) ? 'small' : (in_array('pictures', $kinds, true) ? 'pictures' : 'same')),
            'parts' => $parts, 'newSections' => $newSections, 'updatedSections' => $updatedSections,
        ];
    }

    /** same, pictures, small, updated, new or removed. */
    public static function compare(mixed $before, mixed $after): string
    {
        [$before, $after] = [self::text($before), self::text($after)];
        if (self::squash(self::withPictures($before)) === self::squash(self::withPictures($after))) return 'same';
        [$old, $new] = [self::squash(self::withoutPictures($before)), self::squash(self::withoutPictures($after))];
        if ($old === $new) return 'pictures';
        if ($old === '') return 'new';
        if ($new === '') return 'removed';
        [$a, $b] = [array_count_values(self::words($old)), array_count_values(self::words($new))];
        $gone = array_sum(array_map(fn (string|int $word, int $count): int => max(0, $count - ($b[$word] ?? 0)), array_keys($a), $a));
        $added = array_sum(array_map(fn (string|int $word, int $count): int => max(0, $count - ($a[$word] ?? 0)), array_keys($b), $b));
        $changed = max($gone, $added);
        $share = $changed / max(1, array_sum($a), array_sum($b));

        return ($changed >= 8 && $share >= 0.1) || $changed >= 40 || ($changed >= 3 && $share >= 0.4) ? 'updated' : 'small';
    }

    /** Module names and summaries. Which lessons they hold is already shown lesson by lesson. */
    private static function modules(array $state): array
    {
        return array_map(fn (array $module): array => [$module['title'] ?? '', $module['summary'] ?? ''], $state['outline'] ?? []);
    }

    /** @return list<string> */
    public static function words(string $text): array
    {
        return preg_split('/[^\p{L}\p{M}\p{N}]+/u', mb_strtolower($text), -1, PREG_SPLIT_NO_EMPTY) ?: [];
    }

    /** @return list<array{heading: string, body: string}> */
    private static function sections(array $lesson): array
    {
        $sections = array_values(array_filter($lesson['reading_sections'] ?? [], 'is_array'));
        if ($sections === []) return trim((string) ($lesson['body'] ?? '')) === '' ? [] : [['heading' => '', 'body' => (string) $lesson['body']]];

        return array_map(fn (array $section): array => ['heading' => trim((string) ($section['heading'] ?? '')), 'body' => (string) ($section['body'] ?? '')], $sections);
    }

    /** The old section behind a new one: the same heading, or a renamed section in the same place with mostly the same words. */
    private static function section(array $before, array $section, int $index, array $used): ?int
    {
        foreach ($before as $old => $candidate) {
            if (! in_array($old, $used, true) && mb_strtolower($candidate['heading']) === mb_strtolower($section['heading'])) return $old;
        }
        if (! isset($before[$index]) || in_array($index, $used, true)) return null;
        [$a, $b] = [array_unique(self::words($before[$index]['body'])), array_unique(self::words($section['body']))];

        return count(array_intersect($a, $b)) >= 0.5 * max(1, min(count($a), count($b))) ? $index : null;
    }

    /** A renamed heading counts as part of its section's text. */
    private static function sectionText(array $section, array $other): string
    {
        return $section['heading'] === $other['heading'] ? $section['body'] : $section['heading']."\n".$section['body'];
    }

    private static function takeaways(array $lesson): string
    {
        $rows = array_filter($lesson['takeaway_rows'] ?? [], 'is_array');

        return $rows !== [] ? implode("\n", array_map(fn (array $row): string => trim(($row['topic'] ?? '').' '.($row['remember'] ?? '')), $rows)) : (string) ($lesson['takeaway'] ?? '');
    }

    /** @return list<mixed> */
    private static function checks(array $state, array $lesson): array
    {
        return array_values($state['questions'][$lesson['uid'] ?? ''] ?? []);
    }

    private static function field(array &$fields, string $key, string $label, mixed $before, mixed $after): void
    {
        if ($key === 'cover_path') {
            if (($before ?: null) !== ($after ?: null)) $fields[] = ['key' => $key, 'label' => $label, 'kind' => 'pictures', 'before' => '', 'after' => ''];

            return;
        }
        $kind = self::compare($before, $after);
        if ($kind !== 'same') $fields[] = ['key' => $key, 'label' => $label, 'kind' => $kind, 'before' => self::show($before), 'after' => self::show($after)];
    }

    private static function text(mixed $value): string
    {
        return is_array($value) ? self::flat($value) : trim((string) ($value ?? ''));
    }

    /** The text of a value. Internal ids are not text anyone reads. */
    private static function flat(mixed $value): string
    {
        if (! is_array($value)) return is_string($value) && Str::isUuid($value) ? '' : trim((string) ($value ?? ''));

        return implode("\n", array_filter(array_map(self::flat(...), $value), fn (string $line): bool => $line !== ''));
    }

    private static function squash(string $text): string
    {
        return trim(preg_replace('/\s+/u', ' ', $text) ?? $text);
    }

    /** A copied picture keeps its file name, so only another file counts as another picture. */
    private static function withPictures(string $text): string
    {
        return preg_replace('~\[image=(?:[^\],\n]*/)?([^/\],\n]+),(\d{1,3}),[^\]\n]*\]~', '[image=$1,$2]', $text) ?? $text;
    }

    private static function withoutPictures(string $text): string
    {
        return preg_replace('~\[image=[^\]\n]*\]~', ' ', $text) ?? $text;
    }

    private static function show(mixed $value): string
    {
        $text = self::text($value);
        $text = trim(preg_replace(['~\[image=[^\]\n]*\]~', '/\n{3,}/'], ["(picture)", "\n\n"], $text) ?? $text);

        return mb_strlen($text) > self::TEXT_LIMIT ? mb_substr($text, 0, self::TEXT_LIMIT).'…' : $text;
    }

    /** Longest increasing run: the lessons that kept their order. @return list<int> */
    private static function longestRun(array $order): array
    {
        $best = [];
        $runs = [];
        foreach ($order as $value) {
            $run = [];
            foreach ($runs as $candidate) {
                if (end($candidate) < $value && count($candidate) > count($run)) $run = $candidate;
            }
            $runs[] = [...$run, $value];
            if (count($run) + 1 > count($best)) $best = [...$run, $value];
        }

        return $best;
    }
}
