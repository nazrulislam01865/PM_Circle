<?php

namespace App\Domain\Learning\AiCourses;

use App\Models\AiCourseDraft;
use App\Models\AiCourseLesson;
use App\Models\LearningCourse;

/**
 * Course-level text for the course library: longer description, topic tags, course Q&A, module
 * summaries and the course note. AI fills only what is still blank; anything an administrator saved is kept.
 */
final class CourseDetails
{
    public const MAX_TAGS = 12;

    public const TAG_LENGTH = 80;

    public const MAX_FAQ = 20;

    public const MAX_REFERENCES = 30;

    /**
     * Trimmed, distinct tags (ignoring case) within the library limits.
     *
     * @return list<string>
     */
    public static function tags(mixed $tags): array
    {
        $kept = [];
        foreach (is_array($tags) ? $tags : [] as $tag) {
            $tag = is_string($tag) ? trim(preg_replace('/\s+/u', ' ', ltrim(trim($tag), '#')) ?? '') : '';
            if ($tag !== '' && mb_strlen($tag) <= self::TAG_LENGTH) {
                $kept[mb_strtolower($tag)] ??= $tag;
            }
        }

        return array_slice(array_values($kept), 0, self::MAX_TAGS);
    }

    /** @return array{overview: string, note: string, faq: list<array{question: string, answer: string}>, modules: array<string, string>} */
    public static function stored(AiCourseDraft $draft): array
    {
        $details = is_array($draft->brief['details'] ?? null) ? $draft->brief['details'] : [];
        $modules = [];
        foreach (is_array($details['modules'] ?? null) ? $details['modules'] : [] as $row) {
            if (is_array($row) && trim((string) ($row['summary'] ?? '')) !== '') {
                $modules[(string) ($row['module'] ?? '')] = trim((string) $row['summary']);
            }
        }

        return [
            'overview' => trim((string) ($details['overview'] ?? '')), 'note' => trim((string) ($details['note'] ?? '')),
            'faq' => self::faq($details['faq'] ?? []), 'modules' => $modules,
        ];
    }

    /** @return list<array{question: string, answer: string}> */
    private static function faq(mixed $rows): array
    {
        $faq = [];
        foreach (is_array($rows) ? $rows : [] as $row) {
            $question = trim((string) ($row['question'] ?? ''));
            $answer = trim((string) ($row['answer'] ?? ''));
            if ($question !== '' && $answer !== '') {
                $faq[] = ['question' => $question, 'answer' => $answer];
            }
        }

        return array_slice($faq, 0, self::MAX_FAQ);
    }

    /** @return list<string> module names in lesson order */
    public static function modules(iterable $lessons): array
    {
        $modules = [];
        foreach ($lessons as $lesson) {
            $modules[$lesson->module] = true;
        }

        return array_map('strval', array_keys($modules));
    }

    /**
     * What is still blank, in the wording shown to administrators.
     *
     * @param  iterable<AiCourseLesson>  $lessons
     * @return list<string>
     */
    public static function missing(AiCourseDraft $draft, iterable $lessons): array
    {
        $details = self::stored($draft);
        $missing = [];
        if ($details['overview'] === '') $missing[] = 'About this course';
        if (self::tags($draft->brief['tags'] ?? []) === []) $missing[] = 'Tags';
        if ($details['faq'] === []) $missing[] = 'Course Q&A';
        if (array_diff(self::modules($lessons), array_map('strval', array_keys($details['modules']))) !== []) $missing[] = 'Module summaries';
        if ($details['note'] === '') $missing[] = 'Course note';

        return $missing;
    }

    /**
     * Fill blank fields from a generated answer. The caller holds the draft lock.
     *
     * @param  array<string, mixed>  $result
     */
    public static function fill(AiCourseDraft $draft, array $result): void
    {
        $brief = $draft->brief ?? [];
        $saved = self::stored($draft);
        if (self::tags($brief['tags'] ?? []) === []) {
            $brief['tags'] = array_slice(self::tags(array_map(fn (mixed $tag): string => CourseRichText::plain((string) $tag, self::TAG_LENGTH), $result['tags'] ?? [])), 0, 8);
        }
        $modules = $saved['modules'];
        foreach ($result['module_summaries'] ?? [] as $row) {
            $name = trim((string) ($row['module'] ?? ''));
            if ($name !== '' && ! isset($modules[$name])) {
                $modules[$name] = CourseRichText::plain((string) ($row['summary'] ?? ''), 1000);
            }
        }
        $brief['details'] = [
            'overview' => $saved['overview'] ?: CourseRichText::format((string) ($result['overview'] ?? ''), 6000),
            'note' => $saved['note'] ?: CourseRichText::plain((string) ($result['course_note'] ?? ''), 2000),
            'faq' => $saved['faq'] ?: self::faq(array_map(fn (array $row): array => [
                'question' => CourseRichText::plain((string) ($row['question'] ?? ''), 500), 'answer' => CourseRichText::plain((string) ($row['answer'] ?? ''), 2000),
            ], array_slice($result['faq'] ?? [], 0, 8))),
            'modules' => array_map(fn (string $summary, string|int $module): array => ['module' => (string) $module, 'summary' => $summary], $modules, array_keys($modules)),
        ];
        $draft->forceFill(['brief' => $brief])->save();
    }

    /**
     * The library values for publishing. A blank field is built from the reviewed lessons, never invented.
     *
     * @param  list<AiCourseLesson>  $lessons
     * @return array{overview: string, tags: list<string>, faq: list<array{question: string, answer: string}>, modules: array<string, string>, note: string}
     */
    public static function published(AiCourseDraft $draft, array $lessons): array
    {
        $brief = $draft->brief ?? [];
        $details = self::stored($draft);
        $bangla = ($brief['language'] ?? '') === 'Bangla';
        $names = self::modules($lessons);
        $tags = self::tags($brief['tags'] ?? []) ?: self::tags([$draft->topic, ...array_slice(array_diff($names, ['Core lessons', 'মূল পাঠ']), 0, 5)]);
        $faq = $details['faq'];
        if ($faq === []) {
            // One question from each lesson, so the course page never opens with an empty Q&A.
            $faq = array_slice(self::faq(array_map(fn (AiCourseLesson $lesson): array => $lesson->content['faq'][0] ?? [], $lessons)), 0, 8);
        }
        $modules = [];
        foreach ($names as $name) {
            $modules[$name] = $details['modules'][$name] ?? implode(' ', array_map(
                fn (AiCourseLesson $lesson): string => rtrim($lesson->outcome, " .।").($bangla ? '।' : '.'),
                array_values(array_filter($lessons, fn (AiCourseLesson $lesson): bool => $lesson->module === $name && trim($lesson->outcome) !== '')),
            ));
        }
        $assisted = array_filter($lessons, fn (AiCourseLesson $lesson): bool => $lesson->seed === 'ai') !== [];
        $note = $details['note'] ?: ($assisted ? ($bangla ? 'এই কোর্সের পাঠগুলো এআই-এর সহায়তায় তৈরি এবং প্রকাশের আগে পর্যালোচনা করা হয়েছে।'
            : 'Lessons in this course were drafted with AI assistance and reviewed before publishing.') : '');

        return ['overview' => $details['overview'] ?: $draft->blurb."\n\nWho this course is for: ".$draft->audience,
            'tags' => $tags, 'faq' => $faq, 'modules' => $modules, 'note' => $note];
    }

    /**
     * Author-supplied references as citation rows. A web address becomes the locator, so learners get a real link.
     * Nothing is looked up or added.
     *
     * @param  list<string>  $lines
     * @return list<array{source_title: string, source_locator: string}>
     */
    public static function citations(array $lines): array
    {
        $rows = [];
        foreach (array_slice($lines, 0, self::MAX_REFERENCES) as $line) {
            $line = trim((string) $line);
            $url = '';
            if (preg_match('~(?:https?://|www\.)[^\s<>"]+~iu', $line, $match)) {
                $url = rtrim($match[0], '.,;:!?)]}\'');
                $line = trim(str_replace($url, '', $line), " \t-–—|:()[]<>");
                $url = stripos($url, 'www.') === 0 ? 'https://'.$url : $url;
            }
            $title = preg_match('/[\p{L}\p{N}]/u', $line) ? $line : (string) preg_replace('~^https?://(?:www\.)?([^/?#]+).*$~i', '$1', $url);
            if ($title === '' || mb_strlen($url) > 2000) {
                continue;
            }
            $rows[] = ['source_title' => mb_strlen($title) > 200 ? rtrim(mb_substr($title, 0, 199)).'…' : $title, 'source_locator' => $url];
        }

        return $rows;
    }

    /** @param  list<array{source_title: string, source_locator: string}>  $rows */
    public static function citationText(array $rows): string
    {
        return implode("\n", array_map(fn (array $row): string => $row['source_title'].($row['source_locator'] !== '' ? ' — '.$row['source_locator'] : ''), $rows));
    }

    /** Tags already used in the course library, most used first, for the suggestion list. @return list<string> */
    public static function suggestions(): array
    {
        $count = [];
        $label = [];
        foreach (LearningCourse::query()->latest('id')->limit(200)->get(['id', 'presentation']) as $course) {
            foreach (self::tags($course->presentation['tags'] ?? []) as $tag) {
                $key = mb_strtolower($tag);
                $label[$key] ??= $tag;
                $count[$key] = ($count[$key] ?? 0) + 1;
            }
        }
        arsort($count);

        return array_slice(array_values(array_map(fn (string|int $key): string => $label[$key], array_keys($count))), 0, 60);
    }
}
