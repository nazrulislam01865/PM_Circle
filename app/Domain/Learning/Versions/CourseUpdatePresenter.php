<?php

namespace App\Domain\Learning\Versions;

use App\Models\LearningCourse;
use App\Models\LearningCourseVersion;
use App\Models\User;
use Illuminate\Validation\ValidationException;

/** What the "Review and publish update" and history screens show. The same shapes serve AI courses and library courses. */
final class CourseUpdatePresenter
{
    /** @return array<string, mixed> */
    public static function plan(LearningCourse $course, array $live, array $candidate, ?User $user): array
    {
        $changes = CourseChanges::between($live, $candidate);
        $rules = CourseRewriteCheck::rules($course, $candidate);
        if ($rules['locked'] !== null) $rules['locked']['canChange'] = CourseRewriteCheck::mayOverride($user);

        return [
            'version' => CourseVersions::number($course), 'nextVersion' => CourseVersions::number($course) + 1,
            'fields' => $changes['fields'], 'lessons' => $changes['lessons'], 'counts' => $changes['counts'], 'total' => $changes['total'],
            // New lessons and rewritten text are worth a message. Small fixes and pictures are not.
            'notifyDefault' => $changes['major'],
            'limits' => $rules, 'mayOverride' => CourseRewriteCheck::mayOverride($user),
        ];
    }

    /** @return array<string, list<mixed>> */
    public static function rules(): array
    {
        return ['note' => ['nullable', 'string', 'max:1000'], 'notify' => ['sometimes', 'boolean'], 'override_reason' => ['nullable', 'string', 'min:10', 'max:2000']];
    }

    /** Stop an update that breaks a limit, unless a super admin gives a written reason. */
    public static function enforce(CourseRewriteCheck $check, LearningCourse $course, array $candidate, User $user, ?string $reason): void
    {
        $reason = trim((string) $reason);
        if ($reason !== '') {
            if (! CourseRewriteCheck::mayOverride($user)) throw ValidationException::withMessages(['override_reason' => 'Only a super admin can publish an update that goes over the limits.']);

            return;
        }
        // The provider may take longer than PHP allows an ordinary page.
        set_time_limit(120);
        $result = $check->run($course, $candidate);
        if (! $result['passed']) {
            throw ValidationException::withMessages(['limits' => implode("\n", array_column($result['blockers'], 'message')), ...($result['copy'] ? ['copy' => 'Save it as a new course instead.'] : [])]);
        }
    }

    /** One earlier version: its text, and how it differs from what learners see now. @return array<string, mixed> */
    public static function version(LearningCourse $course, LearningCourseVersion $version): array
    {
        $snapshot = $version->snapshot;
        $changes = CourseChanges::between([...$snapshot, 'questions' => []], [...CourseVersions::state($course), 'questions' => []]);

        return [
            'version' => $version->version, 'title' => $snapshot['title'] ?? '', 'summary' => $snapshot['summary'] ?? '', 'overview' => $snapshot['overview'] ?? '', 'objectives' => $snapshot['objectives'] ?? [],
            'lessons' => array_map(fn (array $lesson): array => ['title' => $lesson['title'] ?? '', 'section' => $lesson['section_title'] ?? '', 'outcome' => $lesson['learning_outcome'] ?? '',
                'sections' => ! empty($lesson['reading_sections']) ? $lesson['reading_sections'] : [['heading' => '', 'body' => $lesson['body'] ?? '']],
                'takeaway' => $lesson['takeaway'] ?? ''], array_values($snapshot['lessons'] ?? [])),
            'since' => ['fields' => $changes['fields'], 'lessons' => array_values(array_filter($changes['lessons'], fn (array $lesson): bool => $lesson['kind'] !== 'same' || $lesson['moved'])), 'total' => $changes['total']],
        ];
    }
}
