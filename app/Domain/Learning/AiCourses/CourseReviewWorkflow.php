<?php

namespace App\Domain\Learning\AiCourses;

use App\Models\AiCourseDraft;
use App\Models\AiCourseLesson;
use App\Models\User;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Illuminate\Support\Facades\Storage;
use Illuminate\Validation\ValidationException;

/** Lesson content, per-lesson review, submission, approval, reopen and discard (prototype saveLesson … removeDraft). */
final class CourseReviewWorkflow
{
    public const TEST_REQUIRED = 'Run the course structure test on the current lesson content in Generate & Test before sending to review.';

    public const STRUCTURE_BLOCKER = 'The course structure test found issues. Fix them under Generate & Test, then send to review again.';

    public const CONTENT_ERROR = 'Save a learning outcome and complete the lesson with three distinct quiz options.';

    /**
     * @param  array<string, mixed>  $data  validated SaveAiCourseLessonContentRequest input: blocks[{title,text}], takeaways, prompt, front, back, q, a, b, c, correct, why,
     *                                      and optionally knowledge_checks[], glossary[], scenario{question,answer}, faq[]
     * @return string|null a warning when the save removed review progress
     */
    public function saveContent(AiCourseDraft $draft, AiCourseLesson $lesson, array $data): ?string
    {
        CourseStage::requireStep($draft, 3);
        $text = fn (string $key): string => trim((string) ($data[$key] ?? ''));
        $blocks = array_map(fn (array $block): array => ['title' => trim((string) ($block['title'] ?? '')), 'text' => trim((string) ($block['text'] ?? ''))], is_array($data['blocks'] ?? null) ? array_values($data['blocks']) : []);
        $takeaways = AiCourseOptions::lines($data['takeaways'] ?? '');
        $options = [$text('a'), $text('b'), $text('c')];
        $correct = filter_var($data['correct'] ?? null, FILTER_VALIDATE_INT);
        $required = array_map($text, ['prompt', 'front', 'back', 'q', 'a', 'b', 'c', 'why']);
        if (trim($lesson->outcome) === '' || $takeaways === [] || in_array('', $required, true) || $blocks === []
            || array_filter($blocks, fn (array $block): bool => $block['title'] === '' || $block['text'] === '')
            || ! is_int($correct) || $correct < 0 || $correct > 2
            || count(array_unique(array_map(fn (string $option): string => mb_strtolower($option), $options))) < 3) {
            throw ValidationException::withMessages(['content' => self::CONTENT_ERROR]);
        }
        $previous = $lesson->content ?? [];
        $next = [
            ...$previous,
            'module' => $previous['module'] ?? $lesson->module,
            'blocks' => array_map(fn (array $block, int $index): array => [...($previous['blocks'][$index] ?? []), ...$block], $blocks, array_keys($blocks)),
            'takeaways' => $takeaways,
            'prompt' => $text('prompt'),
            'cue' => ['front' => $text('front'), 'back' => $text('back')],
            'quiz' => ['q' => $text('q'), 'options' => $options, 'correct' => $correct, 'why' => $text('why')],
        ];
        // Knowledge checks, glossary, scenario and FAQ are replaced only when the body sends them; old drafts start empty.
        $rich = CourseGenerationService::richContent([
            'knowledge_checks' => $data['knowledge_checks'] ?? [], 'glossary' => $data['glossary'] ?? [],
            'scenario' => $data['scenario'] ?? null, 'faq' => $data['faq'] ?? [],
        ]);
        $rich['glossary'] = array_slice(self::pairs($data['glossary'] ?? [], 'term', 'meaning'), 0, 20);
        $rich['faq'] = array_slice(self::pairs($data['faq'] ?? [], 'question', 'answer'), 0, 10);
        foreach (['knowledge_checks' => [], 'glossary' => [], 'scenario' => null, 'faq' => []] as $key => $empty) {
            $next[$key] = array_key_exists($key, $data) ? $rich[$key] : ($previous[$key] ?? $empty);
        }
        foreach (['reading_heading', 'example', 'when_to_apply'] as $key) {
            if (array_key_exists($key, $data)) {
                $next[$key] = $text($key);
            }
        }
        $warning = null;
        $changes = [];
        if (json_encode($next) !== json_encode($lesson->content)) {
            $changes += ['content' => $next, 'reviewed_at' => null, 'reviewed_by' => null];
        }
        // Prototype heuristic: the starter flag clears only when the quiz question AND at least one reading text changed.
        $starter = $lesson->starter;
        if ($starter !== null && $text('q') !== ($starter['question'] ?? null)) {
            foreach ($blocks as $index => $block) {
                if ($block['text'] !== ($starter['reading'][$index] ?? null)) {
                    $changes['starter'] = null;
                    break;
                }
            }
        }
        $valid = isset($changes['content']) && CourseStructureCheck::valid($draft);
        if ($changes !== []) {
            $lesson->forceFill($changes)->save();
        }
        if (isset($changes['content'])) {
            // A course that had passed its structure test is tested again here, so the author stays on the page they edit.
            $passing = $valid && app(CourseStructureCheck::class)->run($draft)['passing'];
            // In review, only the edited lesson needs its review again.
            if (! $passing || $draft->stage !== 'in_review') {
                $warning = $passing ? CourseStage::edited($draft, 'lessons') : CourseStage::move($draft, 'lessons');
            }
        }

        return $warning;
    }

    /**
     * @return list<array<string, string>>
     */
    private static function pairs(mixed $rows, string $a, string $b): array
    {
        return array_values(array_filter(array_map(fn (mixed $row): array => [$a => trim((string) ($row[$a] ?? '')), $b => trim((string) ($row[$b] ?? ''))],
            array_values(array_filter(is_array($rows) ? $rows : [], 'is_array'))), fn (array $row): bool => $row[$a] !== '' && $row[$b] !== ''));
    }

    /** @return array{reviewed: bool, warning: string|null} */
    public function toggleReview(AiCourseDraft $draft, AiCourseLesson $lesson, User $user): array
    {
        if ($lesson->content === null || trim($lesson->outcome) === '' || $lesson->starter !== null || $draft->stage === 'published') {
            throw ValidationException::withMessages(['review' => 'Only a finished lesson draft (not a starter draft) can be marked reviewed before the course is published.']);
        }
        CourseStage::requireStep($draft, 4);
        $reviewed = $lesson->reviewed_at === null;
        if ($reviewed && ($blocker = LessonVisuals::blocker($lesson)) !== null) {
            throw ValidationException::withMessages(['review' => $blocker]);
        }
        $lesson->forceFill(['reviewed_at' => $reviewed ? now() : null, 'reviewed_by' => $reviewed ? $user->id : null])->save();
        // Toggling outside the review stage returns the course to Lessons. On an Approved course this removes the approval, so warn.
        $warning = $draft->stage !== 'in_review' ? CourseStage::move($draft, 'lessons') : null;

        return ['reviewed' => $reviewed, 'warning' => $warning];
    }

    /** @return list<string> reasons the course cannot be sent to review yet */
    public static function submitBlockers(AiCourseDraft $draft, ?Collection $lessons = null, ?bool $current = null): array
    {
        $lessons ??= $draft->lessons()->get();
        $blockers = [];
        if ($lessons->isEmpty()) {
            $blockers[] = 'Add at least one lesson.';
        }
        if ($lessons->contains(fn (AiCourseLesson $lesson): bool => $lesson->content === null || trim($lesson->outcome) === '')) {
            $blockers[] = 'Every lesson needs a learning outcome and saved content.';
        }
        if ($lessons->contains(fn (AiCourseLesson $lesson): bool => $lesson->starter !== null)) {
            $blockers[] = 'Replace the starter drafts with topic-specific reading and quiz questions.';
        }
        if (LessonPictures::pending($draft->id)) {
            $blockers[] = 'Wait until the lesson pictures are ready.';
        }
        if (! ($current ?? CourseStructureCheck::current($draft, $lessons))) {
            $blockers[] = self::TEST_REQUIRED;
        } elseif (($draft->qa['passing'] ?? false) !== true) {
            $blockers[] = self::STRUCTURE_BLOCKER;
        }

        return $blockers;
    }

    public static function canApprove(AiCourseDraft $draft, ?Collection $lessons = null, ?bool $valid = null): bool
    {
        $lessons ??= $draft->lessons()->get();

        return $draft->stage === 'in_review' && (! CourseCoverWorkflow::required($draft) || CourseCoverWorkflow::state($draft) === 'ready') && $lessons->isNotEmpty() && $lessons->every(fn ($lesson): bool => $lesson->reviewed_at !== null) && ($valid ?? CourseStructureCheck::valid($draft, $lessons));
    }

    public function submit(AiCourseDraft $draft): void
    {
        if (! in_array($draft->stage, ['draft', 'outline', 'lessons'], true)) {
            throw ValidationException::withMessages(['draft' => 'Only a course in authoring can be sent to review.']);
        }
        if ($blockers = self::submitBlockers($draft)) {
            throw ValidationException::withMessages(['draft' => $blockers[0]]);
        }
        CourseStage::requireStep($draft, 3);
        $draft->forceFill(['stage' => 'in_review', 'step' => 4])->save();
    }

    public function approve(AiCourseDraft $draft, User $user, ?string $coverVersion = null): void
    {
        DB::transaction(function () use ($draft, $user, $coverVersion): void {
            $draft = AiCourseDraft::query()->whereKey($draft->id)->lockForUpdate()->firstOrFail();
            $lessons = $draft->lessons()->lockForUpdate()->get();
            $qa = $draft->qa ?? [];
            // An editorial rerender in another tab must not be approved using yesterday's preview.
            unset($qa['approved_cover_version'], $qa['approved_cover_digest']);
            if (CourseCoverWorkflow::required($draft) || $draft->cover_image_path !== null) {
                if (CourseCoverWorkflow::state($draft) !== 'ready' || ($bytes = CourseCoverAsset::bytes($draft)) === null) {
                    throw ValidationException::withMessages(['approve' => CourseCoverAsset::NOT_READY]);
                }
                $version = CourseCoverAsset::version($draft);
                if ($coverVersion === null || ! hash_equals($version, $coverVersion)) {
                    throw ValidationException::withMessages(['approve' => 'The course cover changed. Refresh and review the current image before approving.']);
                }
                $qa['approved_cover_version'] = $version;
                $qa['approved_cover_digest'] = hash('sha256', $bytes);
            }
            if (! self::canApprove($draft, $lessons)) {
                throw ValidationException::withMessages(['draft' => 'Review every lesson and run the structure test before approving this course.']);
            }
            CourseStage::requireStep($draft, 4);
            $draft->forceFill(['qa' => $qa, 'stage' => 'approved', 'step' => 5, 'approved_by' => $user->id, 'approved_at' => now(), 'confirm_facts_at' => now(), 'confirm_learner_at' => now()])->save();
        }, 3);
    }

    public function reopen(AiCourseDraft $draft): void
    {
        if (! in_array($draft->stage, ['published', 'approved', 'in_review'], true)) {
            throw ValidationException::withMessages(['draft' => 'Only a course in review, approved or published can be reopened.']);
        }
        // Published releases are unchanged and lesson review flags are kept (prototype behaviour).
        $stage = $draft->lessons()->whereNotNull('content')->exists() ? 'lessons' : 'outline';
        $draft->forceFill(['stage' => $stage, 'confirm_facts_at' => null, 'confirm_learner_at' => null, 'approved_by' => null, 'approved_at' => null])->save();
    }

    public function discard(AiCourseDraft $draft, User $user): void
    {
        DB::transaction(function () use ($draft, $user): void {
            $draftId = (int) $draft->id;
            // A published or archived course keeps its release history and learner-facing versions,
            // so it is only soft-deleted. A working draft is removed from the database for good.
            if ($draft->releases()->exists()) {
                $draft->delete();
            } else {
                // Lessons and jobs cascade on delete; lesson pictures have no foreign key, so clear them first.
                if (Schema::hasTable('ai_course_lesson_pictures')) {
                    DB::table('ai_course_lesson_pictures')->where('draft_id', $draftId)->delete();
                }
                $draft->forceDelete();
                if (CourseCoverHistory::available()) {
                    DB::table('ai_course_cover_images')->where('draft_id', $draftId)->delete();
                }
                // Remove the generated media and cover files this draft owned.
                DB::afterCommit(function () use ($draftId): void {
                    Storage::disk('local')->deleteDirectory(LessonPictures::directory($draftId));
                    Storage::disk('local')->deleteDirectory("course-covers/drafts/{$draftId}");
                });
            }
            DB::table('activity_audit_events')->insert([
                'actor_id' => $user->id, 'member_id' => $user->id, 'event' => 'ai_course_discarded', 'subject_id' => $draftId, 'occurred_at' => now(),
            ]);
        }, 3);
    }
}
