<?php

namespace App\Domain\Learning\AiCourses;

use App\Models\AiCourseDraft;

/** Stage transitions caused by edits, and the warning shown when an edit undoes review progress. */
final class CourseStage
{
    /** Prototype rule: any lesson content → Lessons; else any lesson → Outline; else Draft. */
    public static function fromLessons(AiCourseDraft $draft): string
    {
        $lessons = $draft->lessons()->get(['id', 'content']);
        if ($lessons->contains(fn ($lesson): bool => $lesson->content !== null)) {
            return 'lessons';
        }

        return $lessons->isNotEmpty() ? 'outline' : 'draft';
    }

    /**
     * Move the draft to a new stage after an edit. When the edit takes an In review, Approved or
     * Published course back to authoring, the approval is cleared and a warning is returned
     * (the prototype reset the stage silently).
     */
    public static function move(AiCourseDraft $draft, string $stage): ?string
    {
        $previous = $draft->stage;
        if ($previous === $stage) {
            return null;
        }
        $changes = ['stage' => $stage];
        if (in_array($previous, ['in_review', 'approved', 'published'], true)) {
            $changes += ['confirm_facts_at' => null, 'confirm_learner_at' => null, 'approved_by' => null, 'approved_at' => null];
        }
        $draft->forceFill($changes)->save();

        return self::warning($previous, $stage);
    }

    public static function warning(string $previous, string $stage): ?string
    {
        if (! in_array($previous, ['in_review', 'approved', 'published'], true) || $previous === $stage) {
            return null;
        }
        $label = AiCourseOptions::stageLabel($stage);

        return match ($previous) {
            'published' => "Saved. The published version is unchanged, but this draft has moved back to {$label} and needs review before it can be published again.",
            'approved' => "Saved. This course was Approved, so the approval was removed and it has moved back to {$label}. Run the checks and send it to review again.",
            default => "Saved. This course was In review, so it has moved back to {$label}. Run the checks and send it to review again.",
        };
    }
}
