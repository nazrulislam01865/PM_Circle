<?php

namespace App\Domain\Learning\AiCourses;

use App\Models\AiCourseDraft;
use App\Models\AiCourseLesson;
use App\Models\AiCourseSettings;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

/** Lesson plan edits (prototype add / editOutline / move / remove). Each returns an optional warning. */
final class CourseOutlineService
{
    public function __construct(private readonly CourseBriefService $briefs) {}

    public function addBlank(AiCourseDraft $draft): ?string
    {
        if (! CourseBriefService::complete($draft)) {
            throw ValidationException::withMessages(['draft' => 'Save a complete course brief first.']);
        }
        if ($draft->lessons()->count() >= AiCourseSettings::current()->max_lessons) {
            throw ValidationException::withMessages(['draft' => 'This course already has the maximum number of lessons.']);
        }
        $this->briefs->addLesson($draft, ['seed' => 'manual']);

        return CourseStage::edited($draft, CourseStage::fromLessons($draft));
    }

    /** @param  array<string, mixed>  $values  validated outline fields: title, module, outcome, minutes */
    public function update(AiCourseDraft $draft, AiCourseLesson $lesson, array $values): ?string
    {
        CourseStage::requireStep($draft, 2);
        $values = ['title' => trim($values['title']), 'module' => trim($values['module']), 'outcome' => trim($values['outcome']), 'minutes' => (int) $values['minutes']];
        if ($lesson->title === $values['title'] && $lesson->module === $values['module'] && $lesson->outcome === $values['outcome'] && $lesson->minutes === $values['minutes']) {
            return null;
        }
        $lesson->forceFill([...$values, 'reviewed_at' => null, 'reviewed_by' => null])->save();

        return CourseStage::edited($draft, $draft->lessons()->whereNotNull('content')->exists() ? 'lessons' : 'outline');
    }

    public function move(AiCourseDraft $draft, AiCourseLesson $lesson, string $direction): ?string
    {
        CourseStage::requireStep($draft, 2);
        return DB::transaction(function () use ($draft, $lesson, $direction): ?string {
            $ordered = $draft->lessons()->lockForUpdate()->get()->values();
            $index = $ordered->search(fn (AiCourseLesson $row): bool => $row->id === $lesson->id);
            $target = $direction === 'up' ? $index - 1 : $index + 1;
            if ($index === false || ! isset($ordered[$target])) {
                throw ValidationException::withMessages(['outline' => 'This lesson cannot move further.']);
            }
            $ids = $ordered->pluck('id')->all();
            [$ids[$index], $ids[$target]] = [$ids[$target], $ids[$index]];
            foreach ($ids as $position => $id) {
                AiCourseLesson::query()->whereKey($id)->update(['position' => $position + 1]);
            }

            return CourseStage::edited($draft, $draft->lessons()->whereNotNull('content')->exists() ? 'lessons' : 'outline');
        }, 3);
    }

    public function remove(AiCourseDraft $draft, AiCourseLesson $lesson): ?string
    {
        CourseStage::requireStep($draft, 2);
        return DB::transaction(function () use ($draft, $lesson): ?string {
            $lesson->delete();
            foreach ($draft->lessons()->get() as $position => $row) {
                if ($row->position !== $position + 1) {
                    $row->forceFill(['position' => $position + 1])->save();
                }
            }

            return CourseStage::edited($draft, CourseStage::fromLessons($draft));
        }, 3);
    }
}
