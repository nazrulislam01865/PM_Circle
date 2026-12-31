<?php

namespace App\Domain\Learning\AiCourses;

use App\Domain\AI\Services\GenerationUsage;
use App\Models\AiCourseDraft;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/** Everything AI has used for one course so far: writing, the cover and the lesson pictures. */
final class CourseAiUsage
{
    /** @return array{tokens: int, cost: float, estimated: bool, active: bool, parts: list<array{key: string, label: string, tokens: int, cost: float}>} */
    public static function forDraft(AiCourseDraft $draft): array
    {
        $pictures = Schema::hasTable('ai_course_lesson_pictures')
            ? DB::table('ai_course_lesson_pictures')->where('draft_id', $draft->id)->pluck('id') : [];
        $groups = [
            ['writing', 'Writing', GenerationUsage::forSubjects(['ai_course_job'], DB::table('ai_course_jobs')->where('draft_id', $draft->id)->pluck('id'))],
            ['edits', 'Editing', GenerationUsage::forSubjects([CourseAiEditor::DRAFT_SUBJECT], [$draft->id])],
            ['cover', 'Course cover', GenerationUsage::forSubjects(['course_image'], [$draft->id])],
            ['pictures', 'Lesson pictures', GenerationUsage::forSubjects(['course_lesson_image'], $pictures)],
        ];
        $rows = collect($groups)->flatMap(fn (array $group): array => array_values($group[2]));
        $tokens = fn (array $row): int => $row['inputTokens'] + $row['outputTokens'];

        return [
            'tokens' => (int) $rows->sum($tokens),
            'cost' => round((float) $rows->sum('cost'), 6),
            'estimated' => $rows->contains('estimated', true),
            'active' => $rows->contains(fn (array $row): bool => $row['startedAt'] !== null),
            'parts' => array_map(fn (array $group): array => [
                'key' => $group[0], 'label' => $group[1],
                'tokens' => (int) collect($group[2])->sum($tokens), 'cost' => round((float) collect($group[2])->sum('cost'), 6),
            ], $groups),
        ];
    }
}
