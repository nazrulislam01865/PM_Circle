<?php

namespace App\Domain\Learning\AiCourses;

/**
 * Tables, bar charts, processes, statistics and picture suggestions inside lesson text. The saved form is
 * read by resources/js/components/learning/richFigures.ts; keep both in step.
 */
final class CourseRichFigures
{
    public const PICTURE = '/^\[picture\] (.+)$/mu';

    private const DESCRIPTION = 300;

    /** Each picture is a paid image request. */
    private const PICTURES = 2;

    /**
     * Turn the figure lines the model may write into the saved form. A figure that cannot be drawn correctly
     * becomes a plain list, and a statistic the author never supplied is left out.
     *
     * @param  list<string>  $lines
     * @return list<string>
     */
    public static function convert(array $lines, string $facts): array
    {
        $out = [];
        for ($i = 0; $i < count($lines); $i++) {
            if (preg_match('/^\s*\|.*\|.*$/u', $lines[$i])) {
                $rows = [];
                for (; $i < count($lines) && preg_match('/^\s*\|/u', $lines[$i]); $i++) {
                    $rows[] = $lines[$i];
                }
                $i--;
                array_push($out, ...self::table($rows));
            } elseif (preg_match('/^\s*(?:- )?\*{0,2}(CHART|FLOW|STAT|PICTURE)\*{0,2}:\*{0,2}\s*(.+)$/u', $lines[$i], $match)) {
                $parts = array_values(array_filter(array_map(fn (string $part): string => self::words($part), explode('|', $match[2])), fn (string $part): bool => $part !== ''));
                array_push($out, ...match ($match[1]) {
                    'CHART' => self::chart($parts, $facts),
                    'FLOW' => self::flow($parts),
                    'STAT' => self::stat($parts, $facts),
                    'PICTURE' => ['[picture] '.mb_substr(implode(', ', $parts), 0, self::DESCRIPTION)],
                });
            } else {
                $out[] = $lines[$i];
            }
        }

        return $out;
    }

    /** @param list<string> $rows @return list<string> */
    private static function table(array $rows): array
    {
        $cells = array_values(array_filter(array_map(fn (string $row): array => array_map('trim', explode('|', trim(trim($row), '|'))), $rows),
            fn (array $row): bool => ! self::separator($row) && implode('', $row) !== ''));
        $columns = min(6, count($cells[0] ?? []));
        if (count($cells) < 2 || $columns < 2) {
            return array_map(fn (array $row): string => '- '.implode(' - ', $row), $cells);
        }
        $lines = array_map(fn (array $row): string => '| '.implode(' | ', array_pad(array_slice($row, 0, $columns), $columns, '')).' |', array_slice($cells, 0, 13));
        array_splice($lines, 1, 0, ['|'.str_repeat(' --- |', $columns)]);

        return $lines;
    }

    private static function separator(array $row): bool
    {
        return array_filter($row, fn (string $cell): bool => ! preg_match('/^:?-{2,}:?$/', $cell)) === [];
    }

    private static function chart(array $parts, string $facts): array
    {
        $title = array_shift($parts) ?? '';
        $bars = [];
        foreach (array_slice($parts, 0, 8) as $part) {
            if (preg_match('/^(.+?)\s*[:：]\s*([^:：]+)$/u', $part, $match) && self::amount($match[2]) !== null) {
                $bars[] = [$match[1], trim($match[2])];
            }
        }
        $units = array_unique(array_map(fn (array $bar): string => self::unit($bar[1]), $bars));
        if (count($bars) < 2 || count($bars) !== min(8, count($parts)) || count($units) !== 1 || max(array_map(fn (array $bar): float => self::amount($bar[1]), $bars)) <= 0) {
            return [$title.':', ...array_map(fn (string $part): string => '- '.$part, $parts)];
        }
        // Numbers the author did not supply belong to a made-up example, and the chart must say so.
        $supplied = array_filter($bars, fn (array $bar): bool => self::supplied($bar[1], $facts));
        if (count($supplied) !== count($bars) && ! preg_match('/example|উদাহরণ/iu', $title)) {
            $title = (preg_match('/\p{Bengali}/u', $title) ? 'উদাহরণ: ' : 'Example: ').$title;
        }

        return ['[chart] '.$title.' | '.implode(' | ', array_map(fn (array $bar): string => $bar[0].': '.$bar[1], $bars))];
    }

    private static function flow(array $parts): array
    {
        $title = array_shift($parts) ?? '';
        $parts = array_map(fn (string $part): string => preg_replace('/^[\p{Nd}]+[.)]\s*/u', '', $part) ?? $part, $parts);
        if (count($parts) < 2 || count($parts) > 8) {
            return [$title.':', ...array_map(fn (string $part, int $index): string => ($index + 1).'. '.$part, $parts, array_keys($parts))];
        }

        return ['[flow] '.$title.' | '.implode(' | ', $parts)];
    }

    private static function stat(array $parts, string $facts): array
    {
        return count($parts) >= 2 && self::supplied($parts[0], $facts) ? ['[stat] '.implode(' | ', array_slice($parts, 0, 3))] : [];
    }

    /** The number appears, as a whole number, in what the author wrote. */
    private static function supplied(string $value, string $facts): bool
    {
        $value = self::latin($value);
        if (! preg_match('/\d[\d,]*(?:\.\d+)?/', $value, $match)) {
            return false;
        }
        $number = str_replace(',', '', $match[0]);

        return preg_match('/(?<![\d.])'.preg_quote($number, '/').'(?!\d|\.\d)/', preg_replace('/(?<=\d),(?=\d)/', '', self::latin($facts)) ?? '') === 1;
    }

    private static function amount(string $value): ?float
    {
        $value = self::latin($value);

        return preg_match_all('/\d[\d,]*(?:\.\d+)?/', $value, $match) === 1 && ! preg_match('/[-−–]\s*\d/u', $value) ? (float) str_replace(',', '', $match[0][0]) : null;
    }

    private static function unit(string $value): string
    {
        return mb_strtolower(trim(preg_replace('/\d[\d,]*(?:\.\d+)?/', '', self::latin($value)) ?? ''));
    }

    private static function latin(string $value): string
    {
        return strtr($value, array_combine(['০', '১', '২', '৩', '৪', '৫', '৬', '৭', '৮', '৯'], array_map('strval', range(0, 9))));
    }

    private static function words(string $text): string
    {
        return trim(preg_replace(['~\[link=[^\]]*\]|\[/link\]~u', '/\*\*|==/u', '/[\[\]]/u'], '', $text) ?? $text);
    }

    /** Only the first picture suggestions of a lesson are kept. @param list<array{title: string, text: string}> $blocks */
    public static function limitPictures(array $blocks): array
    {
        $seen = 0;

        return array_map(function (array $block) use (&$seen): array {
            $text = preg_replace_callback(self::PICTURE, function (array $match) use (&$seen): string {
                return ++$seen <= self::PICTURES ? $match[0] : '';
            }, $block['text']) ?? $block['text'];

            return [...$block, 'text' => trim(preg_replace('/\n{3,}/', "\n\n", $text) ?? $text)];
        }, $blocks);
    }

    /** Suggestions are notes to the author and never reach learners. */
    public static function withoutSuggestions(string $text): string
    {
        return trim(preg_replace([self::PICTURE, '/\n{3,}/'], ['', "\n\n"], $text) ?? $text);
    }
}
