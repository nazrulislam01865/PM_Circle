<?php

namespace App\Domain\Learning\AiCourses;

/**
 * Lesson text on its way to the model and back. Pictures travel as {{KEEP_1}} marks, so the model can place them but
 * never change them. A line the model leaves alone returns exactly as it was saved, with all of its formatting.
 */
final class CourseAiEditorText
{
    /** Saved source by the line the model sees. @var array<string, string> */
    private array $lines = [];

    /** @var array<string, string> */
    private array $kept = [];

    /** @var list<string> */
    private array $links = [];

    private int $pictures = 0;

    private int $removed = 0;

    /** @param  bool  $sections  "## " starts a section in course library text */
    public function __construct(private readonly bool $sections = false) {}

    public function open(string $text): string
    {
        $out = [];
        foreach (self::units($text) as $unit) {
            $plain = str_starts_with($unit, '|') && self::wide($unit) ? $this->keep($unit, true) : $this->plain($unit);
            if (trim($plain) !== '') {
                $this->lines[self::key($plain)] ??= $unit;
            }
            $out[] = $plain;
        }

        return implode("\n", $out);
    }

    /** @param  list<string>  $sources  addresses the author gave, besides the links that were already in the text */
    public function close(string $text, int $limit, array $sources, string $facts): string
    {
        $out = [];
        foreach (self::units(str_replace(["\r\n", "\r"], "\n", $text)) as $unit) {
            $saved = $this->lines[self::key($unit)] ?? null;
            if ($saved !== null && trim($unit) !== '') {
                $unit = $this->keep($saved);
            } elseif ($this->sections && preg_match('/^##\s+(?!#)(.+)$/u', $unit, $heading)) {
                $unit = $this->keep('## '.CourseRichText::plain($heading[1], 200));
            }
            $out[] = $unit;
        }
        $text = implode("\n", $out);
        // A mark the model invented stands for nothing.
        $text = preg_replace_callback('/\{\{KEEP_(\d+)\}\}/', fn (array $match): string => isset($this->kept[$match[0]]) ? $match[0] : '', $text) ?? $text;
        $length = array_sum(array_map(fn (string $source, string $mark): int => str_contains($text, $mark) ? mb_strlen($source) - mb_strlen($mark) : 0, $this->kept, array_keys($this->kept)));
        $text = CourseRichText::format($text, max(200, $limit - $length), [...$sources, ...$this->links], $facts);
        // Saved lines may hold picture marks of their own, so they are put back first.
        for ($pass = 0; $pass < 2; $pass++) {
            $text = strtr($text, $this->kept);
        }
        $this->removed = max(0, $this->pictures - count(array_filter(array_slice($this->kept, 0, $this->pictures), fn (string $source): bool => str_contains($text, $source))));

        return trim($text);
    }

    /** Pictures the new text no longer has. */
    public function removed(): int
    {
        return $this->removed;
    }

    /** One line each, except that a table stays together. @return list<string> */
    private static function units(string $text): array
    {
        $units = [];
        $table = false;
        foreach (explode("\n", str_replace("\r\n", "\n", $text)) as $line) {
            $row = preg_match('/^\s*\|.*\|\s*$/u', $line) === 1;
            if ($row && $table) {
                $units[count($units) - 1] .= "\n".$line;
            } else {
                $units[] = $line;
            }
            $table = $row;
        }

        return $units;
    }

    private static function key(string $unit): string
    {
        return preg_replace('/\s+/u', ' ', trim($unit)) ?? trim($unit);
    }

    /** A table larger than the figures AI may write would lose rows on its way back. */
    private static function wide(string $table): bool
    {
        $rows = explode("\n", $table);

        return count($rows) > 14 || substr_count($rows[0], '|') > 7;
    }

    private function keep(string $source, bool $picture = false): string
    {
        $mark = '{{KEEP_'.(count($this->kept) + 1).'}}';
        $this->kept[$mark] = $source;
        $this->pictures += $picture ? 1 : 0;

        return $mark;
    }

    /** The simple marks the model knows. Formatting it does not know is left out of what it reads. */
    private function plain(string $line): string
    {
        if (preg_match('/^\[picture\] .+$/u', $line)) {
            return $this->keep($line, true);
        }
        if (preg_match('/^\[(chart|flow|stat)\] (.+)$/u', $line, $figure)) {
            return mb_strtoupper($figure[1]).': '.$figure[2];
        }
        $line = preg_replace_callback('/\[image=[^\]\n]+\]/u', fn (array $image): string => $this->keep($image[0], true), $line) ?? $line;
        $line = preg_replace_callback('~\[link=(https?://[^\s\[\]<>"]+)\](.*?)\[/link\]~u', function (array $link): string {
            $this->links[] = $link[1];

            return "[{$link[2]}]({$link[1]})";
        }, $line) ?? $line;

        return preg_replace(
            ['/^\[box=[^\]\n]+\](?!\s*$)/u', '~\[decor=[^\]\n]+\](.+?)\[/decor\]~u', '~\[/?(?:box|decor|size|align|indent|b|i|u|s|sup|sub)(?:=[^\]\n]*)?\]~u'],
            ['> ', '==$1==', ''], $line) ?? $line;
    }
}
