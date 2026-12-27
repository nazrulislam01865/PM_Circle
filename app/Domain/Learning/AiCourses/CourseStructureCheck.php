<?php

namespace App\Domain\Learning\AiCourses;

use App\Models\AiCourseDraft;
use App\Models\AiCourseLesson;
use Illuminate\Support\Collection;

/** Eight structural rules (prototype checkCourse plus knowledge checks). It never judges facts, citations or teaching quality. */
final class CourseStructureCheck
{
    /** Any edit to the brief or a lesson changes the fingerprint; reviewer checkmarks do not. */
    public static function fingerprint(AiCourseDraft $draft, ?Collection $lessons = null): string
    {
        // Callers may share an explicitly fetched snapshot; never trust a cached model relation.
        $lessons ??= $draft->lessons()->get();

        return hash('sha256', json_encode([
            'title' => $draft->title, 'topic' => $draft->topic, 'blurb' => $draft->blurb, 'tier' => $draft->tier,
            'level' => $draft->level, 'audience' => $draft->audience,
            'lessons' => $lessons->map(fn (AiCourseLesson $lesson): array => [
                'uid' => $lesson->uid, 'title' => $lesson->title, 'module' => $lesson->module, 'outcome' => $lesson->outcome,
                'minutes' => $lesson->minutes, 'seed' => $lesson->seed, 'content' => $lesson->content, 'starter' => $lesson->starter !== null,
            ])->values()->all(),
        ], JSON_THROW_ON_ERROR | JSON_UNESCAPED_UNICODE));
    }

    /** @return list<string> */
    public static function missing(AiCourseLesson $lesson): array
    {
        $content = $lesson->content;
        $missing = [];
        $filled = fn (mixed $value): bool => is_string($value) && trim($value) !== '';
        if (! $filled($lesson->outcome)) {
            $missing[] = 'learning outcome';
        }
        $blocks = $content['blocks'] ?? [];
        if (! is_array($blocks) || $blocks === [] || array_filter($blocks, fn ($block): bool => ! $filled($block['title'] ?? null) || ! $filled($block['text'] ?? null))) {
            $missing[] = 'reading';
        }
        if (empty($content['takeaways'])) {
            $missing[] = 'takeaways';
        }
        if (! $filled($content['prompt'] ?? null)) {
            $missing[] = 'practice';
        }
        if (! $filled($content['cue']['front'] ?? null) || ! $filled($content['cue']['back'] ?? null)) {
            $missing[] = 'cue card';
        }
        $quiz = $content['quiz'] ?? [];
        $options = is_array($quiz['options'] ?? null) ? $quiz['options'] : [];
        $correct = $quiz['correct'] ?? null;
        // Uniqueness ignores case here too, the same as the lesson save (approved quirk fix).
        if (! $filled($quiz['q'] ?? null) || ! $filled($quiz['why'] ?? null) || count($options) !== 3
            || count(array_unique(array_map(fn ($option): string => mb_strtolower(trim((string) $option)), $options))) !== 3
            || ! is_int($correct) || ! $filled($options[$correct] ?? null)) {
            $missing[] = 'quiz and answer explanation';
        }
        if ($lesson->starter !== null) {
            $missing[] = 'topic-specific reading and quiz';
        }
        // Rule 8: at least one knowledge check, and every check valid for its type under the course question bank rules.
        $checks = is_array($content['knowledge_checks'] ?? null) ? $content['knowledge_checks'] : [];
        $choices = CourseKnowledgeChecks::choices();
        if ($checks === [] || array_filter($checks, fn (mixed $check): bool => ! is_array($check) || CourseKnowledgeChecks::errors($check, $choices) !== [])) {
            $missing[] = 'knowledge checks';
        }

        return $missing;
    }

    /** @return array{passing: bool, issues: list<array{name: string, missing: list<string>}>, fingerprint: string, checked_at: string} */
    public function run(AiCourseDraft $draft): array
    {
        $draft->load('lessons');
        $issues = [];
        foreach ($draft->lessons as $lesson) {
            if ($missing = self::missing($lesson)) {
                $issues[] = ['name' => $lesson->title, 'missing' => $missing];
            }
        }
        if ($draft->lessons->isEmpty()) {
            $issues[] = ['name' => 'Course', 'missing' => ['at least one lesson']];
        }
        $qa = ['passing' => $issues === [], 'issues' => $issues, 'fingerprint' => self::fingerprint($draft), 'checked_at' => now()->toIso8601String()];
        if (($draft->qa['fingerprint'] ?? null) === $qa['fingerprint']) {
            $qa += array_intersect_key($draft->qa, array_flip(['approved_cover_version', 'approved_cover_digest']));
        }
        $draft->forceFill(['qa' => $qa])->save();

        return $qa;
    }

    public static function current(AiCourseDraft $draft, ?Collection $lessons = null): bool
    {
        return is_array($draft->qa) && ($draft->qa['fingerprint'] ?? null) === self::fingerprint($draft, $lessons);
    }

    public static function valid(AiCourseDraft $draft, ?Collection $lessons = null): bool
    {
        return is_array($draft->qa) && ($draft->qa['passing'] ?? false) === true && self::current($draft, $lessons);
    }
}
