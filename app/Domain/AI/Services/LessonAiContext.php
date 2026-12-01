<?php

namespace App\Domain\AI\Services;

use App\Domain\AI\Support\AiFailure;
use App\Domain\Billing\Queries\CurrentMemberPlan;
use App\Models\LearningCourse;
use App\Models\User;
use App\Services\Learning\CourseAccess;
use App\Services\Learning\CourseLessonProgress;

/** Resolve only published, entitled lesson content; never include private notes or quiz answer keys. */
final class LessonAiContext
{
    public function __construct(
        private readonly CourseAccess $access,
        private readonly CourseLessonProgress $progress,
        private readonly CurrentMemberPlan $plans,
    ) {}

    public static function isLesson(?string $type): bool
    {
        return str_starts_with($type ?? '', 'lesson:');
    }

    public function authorized(User $user, array $subject): array
    {
        $key = (string) ($subject['lesson_key'] ?? '');
        if (! preg_match('/^[a-f0-9]{64}$/D', $key)) {
            throw new AiFailure('SUBJECT_NOT_ACCESSIBLE', 404);
        }
        $course = LearningCourse::query()->where('slug', $subject['course_slug'] ?? '')->where('is_published', true)->first();
        if (! $course || ! $this->access->canReadMember($user, $course, $this->plans)) {
            throw new AiFailure('SUBJECT_NOT_ACCESSIBLE', 404);
        }
        $lesson = collect($this->progress->lessons($course))->firstWhere('key', $key);
        if (! $lesson) {
            throw new AiFailure('SUBJECT_NOT_ACCESSIBLE', 404);
        }
        // Lossless base64url encoding fits the existing 50-character subject_type column.
        $scope = 'lesson:'.rtrim(strtr(base64_encode(hex2bin($key)), '+/', '-_'), '=');
        return [$course, $lesson, $scope];
    }

    public function resolve(User $user, array $subject, string $message): array
    {
        [$course, $lesson, $scope] = $this->authorized($user, $subject);
        $reading = mb_substr($lesson['body'], 0, 16000);
        $headings = [];
        $offset = 0;
        foreach ($lesson['reading_sections'] ?? [] as $section) {
            $heading = (string) ($section['heading'] ?? '');
            if ($heading !== '' && $offset + mb_strlen($heading) < mb_strlen($reading)) $headings[] = $heading;
            $offset += mb_strlen($heading) + mb_strlen((string) ($section['body'] ?? '')) + 3;
        }
        return [
            'subject_type' => $scope, 'subject_id' => (int) $course->id,
            'context' => [
                'course_title' => $course->title,
                'lesson_title' => $lesson['title'],
                'reading' => $reading,
                'reading_headings' => $headings,
                'learning_outcome' => mb_substr($lesson['learning_outcome'] ?? '', 0, 1500),
                'transcript' => mb_substr($lesson['transcript'] ?? '', 0, 4000),
                'key_takeaways' => array_map(fn ($text) => mb_substr($text, 0, 1500), array_intersect_key($lesson, array_flip(['takeaway', 'when_to_apply', 'example', 'application']))),
                'references' => mb_substr($lesson['references'] ?? '', 0, 1500),
                'requested_language' => $subject['language'] ?? null,
                // Budget for the gateway's bounded conversation history as well as the lesson.
                'estimated_input_chars' => mb_strlen($reading) + 33000,
            ],
            'message' => $message,
        ];
    }
}
