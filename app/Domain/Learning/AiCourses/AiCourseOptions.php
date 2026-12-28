<?php

namespace App\Domain\Learning\AiCourses;

use App\Support\Admin\CourseMasterData;

/** Fixed choices and labels shared by the AI course authoring screens (prototype copy, verbatim). */
final class AiCourseOptions
{
    public const MAX_DRAFTS = 8;

    public const MAX_RELEASES = 12;

    public const STAGES = ['draft' => 'Draft', 'outline' => 'Outline', 'lessons' => 'Lessons', 'in_review' => 'In review', 'approved' => 'Approved', 'published' => 'Published'];

    public const LEVELS = ['Foundations', 'Intermediate', 'Advanced'];

    public const TIERS = ['Free', 'Plus', 'Premium'];

    public const LANGUAGES = ['English', 'Bangla'];

    public const TONES = ['Clear and practical', 'Coach-led', 'Concise and technical'];

    public const VISUALS = ['Only when useful', 'Worked example or table', 'Diagram or process map', 'Calculation and practice tool'];

    /** learning_courses.access_tier for each authoring plan. */
    public const TIER_ACCESS = ['Free' => 'free', 'Plus' => 'paid', 'Premium' => 'pro'];

    /** learning_courses.level for each authoring difficulty (course level master data). */
    public const LEVEL_MAP = ['Foundations' => 'Beginner', 'Intermediate' => 'Intermediate', 'Advanced' => 'Advanced'];

    public static function stageLabel(string $stage): string
    {
        return self::STAGES[$stage] ?? ucfirst($stage);
    }

    public static function defaultModule(string $language): string
    {
        return $language === 'Bangla' ? 'মূল পাঠ' : 'Core lessons';
    }

    /** @return array<string, list<array{value: string, label: string}>> */
    public static function forms(): array
    {
        $plain = self::plain(...);

        return [
            'topics' => array_values(CourseMasterData::categoryOptions()),
            'levels' => $plain(self::LEVELS),
            'tiers' => $plain(self::TIERS),
            'languages' => $plain(self::LANGUAGES),
            'tones' => $plain(self::TONES),
            'visuals' => $plain(self::VISUALS),
            // Tags already used in the course library, offered as suggestions.
            'tags' => $plain(CourseDetails::suggestions()),
            // Knowledge check choices: active course master data (questionTypes, difficulties, questionKinds).
            ...CourseKnowledgeChecks::options(),
        ];
    }

    /**
     * @param  list<string>  $values
     * @return list<array{value: string, label: string}>
     */
    private static function plain(array $values): array
    {
        return array_map(fn (string $value): array => ['value' => $value, 'label' => $value], $values);
    }

    /**
     * Split a newline-separated textarea into trimmed, non-empty lines.
     *
     * @return list<string>
     */
    public static function lines(?string $value): array
    {
        return array_values(array_filter(array_map('trim', preg_split('/\r?\n/', (string) $value) ?: []), fn (string $line): bool => $line !== ''));
    }
}
