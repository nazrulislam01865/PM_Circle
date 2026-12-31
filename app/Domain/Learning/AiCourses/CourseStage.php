<?php

namespace App\Domain\Learning\AiCourses;

use App\Models\AiCourseDraft;
use App\Models\AiCourseLesson;
use Illuminate\Support\Collection;
use Illuminate\Validation\ValidationException;

/** Stage transitions caused by edits, and the warning shown when an edit undoes review progress. */
final class CourseStage
{
    /**
     * Saved course facts, not the last visited tab, determine which stage is open.
     *
     * @param  Collection<int, AiCourseLesson>|null  $lessons
     * @return array{maxStep: int, reason: string|null}
     */
    public static function progress(AiCourseDraft $draft, ?Collection $lessons = null, int $through = 5): array
    {
        if ($through >= 2 && ! CourseBriefService::complete($draft)) {
            return ['maxStep' => 1, 'reason' => 'Save the required course information before starting the lesson plan.'];
        }
        if ($through >= 3) {
            $lessons ??= $draft->lessons()->get();
            if ($lessons->isEmpty() || $lessons->contains(fn (AiCourseLesson $lesson): bool =>
                trim((string) $lesson->title) === '' || trim((string) $lesson->module) === '' || trim((string) $lesson->outcome) === ''
                || $lesson->minutes < 1 || $lesson->minutes > 120)) {
                return ['maxStep' => 2, 'reason' => 'Save a lesson plan with a title, module, outcome and duration for every lesson.'];
            }
            if ($through >= 4 && ! CourseStructureCheck::valid($draft, $lessons)) {
                return ['maxStep' => 3, 'reason' => 'Complete each lesson and pass the course structure test before opening review.'];
            }
            if ($through >= 5 && (! in_array($draft->stage, ['approved', 'published'], true)
                || ($draft->stage === 'approved' && ! $draft->approved_by)
                || ! $draft->approved_at || ! $draft->confirm_facts_at || ! $draft->confirm_learner_at
                || $lessons->contains(fn (AiCourseLesson $lesson): bool => $lesson->reviewed_at === null))) {
                return ['maxStep' => 4, 'reason' => 'Review every lesson and approve this version before opening publishing.'];
            }
        }

        return ['maxStep' => $through, 'reason' => null];
    }

    /** The same gates also apply to direct mutation requests, not just workspace links. */
    public static function requireStep(AiCourseDraft $draft, int $step): void
    {
        $progress = self::progress($draft, through: $step);
        if ($progress['maxStep'] < $step) {
            throw ValidationException::withMessages(['draft' => $progress['reason']]);
        }
    }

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

    /**
     * An edit of a course that is live, or approved, goes straight back to review when its structure is still complete, so
     * only the changed lessons need approval again. Anything else returns to the stage given.
     */
    public static function edited(AiCourseDraft $draft, string $stage): ?string
    {
        $live = $draft->published_release_id !== null && $draft->stage === 'in_review';
        if (($live || in_array($draft->stage, ['approved', 'published'], true)) && app(CourseStructureCheck::class)->run($draft)['passing']) {
            $stage = 'in_review';
        }

        return self::move($draft, $stage);
    }

    public static function warning(string $previous, string $stage): ?string
    {
        if (! in_array($previous, ['in_review', 'approved', 'published'], true) || $previous === $stage) {
            return null;
        }
        $label = AiCourseOptions::stageLabel($stage);

        return match ($previous) {
            'published' => 'Saved as an unpublished change. Learners still see the published version until you publish this update.',
            'approved' => $stage === 'in_review' ? 'Saved. Check this change again, then approve the course.' : "Saved. This course was Approved, so the approval was removed and it has moved back to {$label}. Run the checks and send it to review again.",
            default => "Saved. This course was In review, so it has moved back to {$label}. Run the checks and send it to review again.",
        };
    }
}
