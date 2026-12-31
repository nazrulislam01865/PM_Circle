<?php

namespace App\Domain\Learning\Versions;

/**
 * Publishing an AI course again used to replace everything in the Course library. Each part is now compared three ways:
 * what the AI workspace published last time (base), what is in the library now (live) and what it publishes now (next).
 * A part that was changed only in the library stays. A part changed in both places needs a person's choice.
 */
final class LibraryMerge
{
    private const FIELDS = ['title' => 'Course title', 'summary' => 'Short summary', 'overview' => 'Overview', 'level' => 'Level', 'minutes' => 'Course length', 'access_tier' => 'Access plan', 'objectives' => 'Learning goals'];

    private const PARTS = [
        'title' => ['title', 'topic_title'], 'module' => ['section_title'], 'learning outcome' => ['learning_outcome'],
        'reading' => ['reading_sections', 'body', 'reading_heading', 'reading_formatted'], 'reading time' => ['read_minutes'],
        'takeaways, example and practice' => ['takeaway', 'takeaway_rows', 'takeaway_order', 'example', 'when_to_apply', 'application'],
        'references' => ['references', 'reference_citations'], 'cue cards' => ['cue_cards'], 'practice scenario' => ['practice_scenario'], 'glossary' => ['glossary'],
        'questions and answers' => ['faq'], 'video' => ['video_url', 'video_seconds', 'transcript', 'lesson_type'], 'picture' => ['image_url', 'image_path'],
    ];

    /** Set by the editor itself, so a difference is not somebody's change. */
    private const IGNORED = ['reading_formatted', 'takeaway_order', 'lesson_type', 'topic_title', 'uid', 'module_id', 'lesson_id', 'key'];

    /**
     * @param  array<string, mixed>  $base  may lack fields that older releases did not record; those follow the AI workspace
     * @param  array<string, mixed>  $live
     * @param  array<string, mixed>  $next
     * @return array{data: array<string, mixed>, kept: list<string>, conflicts: list<string>}
     */
    public static function merge(array $base, array $live, array $next, bool $replace = false): array
    {
        $kept = [];
        $conflicts = [];
        $pick = function (string $label, mixed $was, mixed $library, mixed $new) use (&$kept, &$conflicts, $replace): bool {
            [$was, $library, $new] = [self::plain($was), self::plain($library), self::plain($new)];
            if ($library === $was || $library === $new) return false;
            if ($new === $was) {
                $kept[] = $label;

                return true;
            }
            $conflicts[] = $label;

            return ! $replace;
        };
        $data = $next;
        foreach (self::FIELDS as $field => $label) {
            if (array_key_exists($field, $base) && $pick($label, $base[$field], $live[$field] ?? null, $next[$field] ?? null)) $data[$field] = $live[$field];
        }
        foreach (isset($base['presentation']) ? array_keys($next['presentation'] ?? []) : [] as $field) {
            if ($pick('Course page: '.str_replace('_', ' ', $field), $base['presentation'][$field] ?? null, $live['presentation'][$field] ?? null, $next['presentation'][$field] ?? null)) {
                $data['presentation'][$field] = $live['presentation'][$field] ?? null;
            }
        }
        $data['presentation'] = [...($live['presentation'] ?? []), ...($data['presentation'] ?? [])];
        [$was, $library, $new] = [self::byUid($base['lessons'] ?? []), self::byUid($live['lessons'] ?? []), self::byUid($next['lessons'] ?? [])];
        $lessons = [];
        foreach ($new as $uid => $lesson) {
            $title = (string) $lesson['title'];
            if (! isset($library[$uid])) {
                if (isset($was[$uid]) && $pick("“{$title}” was removed in the Course library", $was[$uid], null, $lesson)) continue;
                $lessons[$uid] = $lesson;

                continue;
            }
            foreach (isset($was[$uid]) ? self::PARTS : [] as $label => $keys) {
                $part = fn (array $source): array => array_intersect_key($source, array_flip($keys));
                if (! $pick("“{$title}”: {$label}", self::reading($part($was[$uid])), self::reading($part($library[$uid])), self::reading($part($lesson)))) continue;
                $lesson = [...array_diff_key($lesson, array_flip($keys)), ...$part($library[$uid])];
            }
            $lessons[$uid] = $lesson;
        }
        foreach ($library as $uid => $lesson) {
            if (isset($new[$uid])) continue;
            // A lesson that only the library has stays. One that the AI workspace removed goes, unless the library changed it.
            if (! isset($was[$uid])) $kept[] = "“{$lesson['title']}” was added in the Course library";
            elseif (! $pick("“{$lesson['title']}” was removed here", $was[$uid], $lesson, null)) continue;
            $lessons[$uid] = $lesson;
        }
        $order = fn (array ...$lists): array => self::order(array_keys($lessons), ...array_map('array_keys', $lists));
        $shared = fn (array $list): array => array_values(array_intersect(array_keys($list), array_keys($was), array_keys($library), array_keys($new)));
        $libraryOrder = $shared($library) !== $shared($was) && $shared($new) === $shared($was);
        $data['lessons'] = array_map(fn (string $uid): array => array_diff_key($lessons[$uid], ['module_id' => 0, 'lesson_id' => 0]), $libraryOrder ? $order($library, $new) : $order($new, $library));
        $summaries = fn (array $state): array => array_column($state['outline'] ?? [], 'summary', 'title');
        [$wasText, $liveText, $newText] = [$summaries($base), $summaries($live), $summaries($next)];
        $outline = [];
        foreach ($data['lessons'] as $lesson) {
            $module = (string) ($lesson['section_title'] ?? '');
            if ($module === '') continue;
            $outline[$module] ??= ['title' => $module, 'topics' => [], 'summary' => isset($base['outline'], $liveText[$module]) && (! isset($newText[$module]) || $pick("Module “{$module}”: summary", $wasText[$module] ?? null, $liveText[$module], $newText[$module]))
                ? $liveText[$module] : ($newText[$module] ?? $liveText[$module] ?? '')];
            $outline[$module]['topics'][] = $lesson['title'];
        }
        $data['outline'] = array_values($outline);

        return ['data' => $data, 'kept' => array_values(array_unique($kept)), 'conflicts' => array_values(array_unique($conflicts))];
    }

    /**
     * Question changes made in the AI workspace since its last release. Questions edited or added in the library are left alone.
     *
     * @param  list<array<string, mixed>>  $base
     * @param  list<array<string, mixed>>  $next
     * @return array{remove: list<string>, add: list<array<string, mixed>>} prompts to unpublish, and checks to add
     */
    public static function questions(array $base, array $next): array
    {
        $key = fn (array $question): string => (string) json_encode(self::plain(CourseVersions::question($question)));
        [$was, $new] = [array_map($key, $base), array_map($key, $next)];

        return ['remove' => array_values(array_map(fn (array $question): string => (string) $question['prompt'], array_filter($base, fn (array $question): bool => ! in_array($key($question), $new, true)))),
            'add' => array_values(array_filter($next, fn (array $question): bool => ! in_array($key($question), $was, true)))];
    }

    /** The reading text is stored twice; its sections are the original. */
    private static function reading(array $part): array
    {
        return ! empty($part['reading_sections']) ? array_diff_key($part, ['body' => 0]) : $part;
    }

    /** @return array<string, array<string, mixed>> */
    private static function byUid(array $lessons): array
    {
        return array_column(array_filter($lessons, fn (array $lesson): bool => ! empty($lesson['uid'])), null, 'uid');
    }

    /** Follow the first list; what only the second has goes after the lesson it stood behind. */
    private static function order(array $keep, array $first, array $second): array
    {
        $order = array_values(array_intersect($first, $keep));
        $previous = null;
        foreach ($second as $uid) {
            if (! in_array($uid, $keep, true)) continue;
            if (! in_array($uid, $order, true)) {
                $at = $previous === null ? 0 : array_search($previous, $order, true) + 1;
                array_splice($order, $at, 0, [$uid]);
            }
            $previous = $uid;
        }

        return $order;
    }

    /** Text without layout differences, empty values and picture folders. */
    private static function plain(mixed $value): mixed
    {
        if (is_array($value)) {
            $value = array_filter(array_map(self::plain(...), array_diff_key($value, array_flip(self::IGNORED))), fn (mixed $item): bool => $item !== null);
            if (! array_is_list($value)) ksort($value);

            return $value === [] ? null : $value;
        }
        if (is_bool($value) || $value === null) return $value;
        $text = preg_replace(['~\[image=(?:[^\],\n]*/)?([^/\],\n]+),(\d{1,3}),[^\]\n]*\]~', '/\s+/u'], ['[image=$1,$2]', ' '], (string) $value) ?? (string) $value;

        return trim($text) === '' ? null : trim($text);
    }
}
