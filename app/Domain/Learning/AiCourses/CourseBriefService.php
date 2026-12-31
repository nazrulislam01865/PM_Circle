<?php

namespace App\Domain\Learning\AiCourses;

use App\Domain\Learning\Versions\CourseRewriteCheck;
use App\Models\AiCourseDraft;
use App\Models\LearningCourse;
use App\Models\AiCourseLesson;
use App\Models\AiCourseSettings;
use App\Models\User;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;

/** Create a draft from the Create Course brief and edit its course information (prototype CourseBrief.reads / saveBrief). */
final class CourseBriefService
{
    /** @param  array<string, mixed>  $data  validated StoreAiCourseRequest input */
    public function create(User $user, array $data): AiCourseDraft
    {
        $settings = AiCourseSettings::current();

        return DB::transaction(function () use ($user, $data, $settings): AiCourseDraft {
            $language = (string) $data['language'];
            $manual = $data['mode'] === 'manual';
            $entries = $manual ? array_map(fn (array $row): array => [
                'title' => trim((string) $row['title']),
                'module' => trim((string) ($row['module'] ?? '')) ?: AiCourseOptions::defaultModule($language),
                'outcome' => trim((string) $row['outcome']),
                'minutes' => (int) $row['minutes'],
            ], array_values($data['lessons'] ?? [])) : [];
            $count = $manual ? count($entries) : (int) $data['count'];
            $minutes = $manual ? (int) round(array_sum(array_column($entries, 'minutes')) / max(1, count($entries))) : (int) $data['minutes'];
            if ($count < 1 || $count > $settings->max_lessons || $minutes < 1 || $minutes > 120) {
                throw ValidationException::withMessages(['count' => 'Stay within the lesson limit and set 1–120 minutes per lesson.']);
            }
            $draft = AiCourseDraft::query()->create([
                'uuid' => (string) Str::uuid(), 'created_by' => $user->id,
                // A cover is made automatically only when the author asked for one.
                'cover_required' => $cover = (bool) $settings->cover_enabled && (bool) ($data['cover_auto'] ?? false),
                'title' => trim((string) $data['title']), 'topic' => trim((string) $data['topic']),
                'tier' => $data['tier'], 'level' => $data['level'],
                'audience' => trim((string) $data['audience']), 'blurb' => trim((string) $data['blurb']),
                'brief' => [
                    'language' => $language, 'mode' => $data['mode'], 'goals' => AiCourseOptions::lines($data['goals'] ?? ''),
                    'minutes' => $minutes, 'count' => $count,
                    'prerequisites' => trim((string) ($data['prerequisites'] ?? '')), 'context' => trim((string) ($data['context'] ?? '')),
                    'tone' => (string) $data['tone'], 'references' => AiCourseOptions::lines($data['references'] ?? ''),
                    'constraints' => trim((string) ($data['constraints'] ?? '')), 'visual' => (string) $data['visual'],
                    'tags' => CourseDetails::tags($data['tags'] ?? []),
                    'cover_auto' => $cover, 'cover_prompt' => trim((string) ($data['cover_prompt'] ?? '')),
                ],
                'stage' => $entries ? 'outline' : 'draft', 'step' => 2,
            ]);
            foreach ($entries as $index => $entry) {
                // Planned rows can be drafted by the generator; the outline itself is never replaced.
                $this->addLesson($draft, $entry + ['seed' => 'ai'], $index + 1);
            }

            if ($entries && $draft->cover_required) DB::afterCommit(fn () => CourseCoverWorkflow::automatic($draft));

            return $draft;
        }, 3);
    }

    /** @param  array{title?: string, module?: string, outcome?: string, minutes?: int, seed?: string}  $values */
    public function addLesson(AiCourseDraft $draft, array $values, ?int $position = null): AiCourseLesson
    {
        $position ??= (int) $draft->lessons()->max('position') + 1;

        return AiCourseLesson::query()->create([
            'draft_id' => $draft->id, 'position' => $position, 'uid' => (string) Str::uuid(),
            'title' => $values['title'] ?? 'Untitled lesson', 'module' => $values['module'] ?? 'Core lessons',
            'outcome' => $values['outcome'] ?? '', 'minutes' => $values['minutes'] ?? 5,
            'seed' => $values['seed'] ?? 'manual',
        ]);
    }

    /**
     * Save Course Brief fields. Any change returns the stage to Lessons (content exists) or Draft.
     *
     * @param  array<string, mixed>  $values  validated brief fields: title, topic, tier, level, audience, blurb and optionally tags
     * @return string|null a warning when the edit removed review progress
     */
    public function update(AiCourseDraft $draft, array $values, ?User $user = null): ?string
    {
        $values = self::hold($draft, $values, $user);
        $tags = array_key_exists('tags', $values) ? CourseDetails::tags($values['tags']) : null;
        unset($values['tags']);
        $values = array_map(fn ($value): string => trim((string) $value), $values);
        $changed = array_filter($values, fn (string $value, string $key): bool => $draft->getAttribute($key) !== $value, ARRAY_FILTER_USE_BOTH);
        if ($tags !== null && $tags !== CourseDetails::tags($draft->brief['tags'] ?? [])) {
            $changed['brief'] = [...($draft->brief ?? []), 'tags' => $tags];
        }

        return $this->saveChanges($draft, $changed);
    }

    /**
     * Once people have joined the live course, its name, level and access plan stay, for everyone but a super admin.
     *
     * @param  array<string, mixed>  $values  draft columns
     * @return array<string, mixed>
     */
    public static function hold(AiCourseDraft $draft, array $values, ?User $user): array
    {
        $course = $draft->learning_course_id ? LearningCourse::query()->find($draft->learning_course_id) : null;
        $locked = $course ? CourseRewriteCheck::locked($course, $user) : null;
        if ($locked === null || $locked['canChange']) return $values;
        if (array_key_exists('title', $values)) $values['title'] = $locked['title'];
        $level = array_search($locked['level'], AiCourseOptions::LEVEL_MAP, true);
        if (array_key_exists('level', $values) && $level !== false) $values['level'] = $level;
        $tier = array_search($locked['plan'], AiCourseOptions::TIER_ACCESS, true);
        if (array_key_exists('tier', $values) && $tier !== false && CourseRewriteCheck::stricter(AiCourseOptions::TIER_ACCESS[$values['tier']] ?? null, $locked['plan'])) $values['tier'] = $tier;

        return $values;
    }

    /**
     * Save the course page text (About, tags, course Q&A, module summaries, course note).
     *
     * @param  array{overview?: string|null, note?: string|null, tags?: list<string>, faq?: list<array<string, string>>, modules?: list<array<string, string>>}  $data
     */
    public function updateDetails(AiCourseDraft $draft, array $data): ?string
    {
        return DB::transaction(function () use ($draft, $data): ?string {
            $draft = AiCourseDraft::query()->whereKey($draft->id)->lockForUpdate()->firstOrFail();
            $clean = fn (array $rows, string $a, string $b): array => array_map(fn (array $row): array => [$a => trim((string) $row[$a]), $b => trim((string) ($row[$b] ?? ''))], array_values($rows));
            $brief = [...($draft->brief ?? []), 'tags' => CourseDetails::tags($data['tags'] ?? []), 'details' => [
                'overview' => trim((string) ($data['overview'] ?? '')), 'note' => trim((string) ($data['note'] ?? '')),
                'faq' => $clean($data['faq'] ?? [], 'question', 'answer'),
                'modules' => array_values(array_filter($clean($data['modules'] ?? [], 'module', 'summary'), fn (array $row): bool => $row['summary'] !== '')),
            ]];

            return $this->saveChanges($draft, json_encode($brief) === json_encode($draft->brief) ? [] : ['brief' => $brief]);
        }, 3);
    }

    /** @param  array<string, mixed>  $changed */
    private function saveChanges(AiCourseDraft $draft, array $changed): ?string
    {
        if ($changed === []) {
            return null;
        }
        $draft->forceFill($changed)->save();
        $stage = $draft->lessons()->whereNotNull('content')->exists() ? 'lessons' : (array_keys($changed) === ['brief'] && $draft->lessons()->exists() ? 'outline' : 'draft');

        return CourseStage::edited($draft, $stage);
    }

    public static function complete(AiCourseDraft $draft): bool
    {
        return trim((string) $draft->title) !== '' && trim((string) $draft->topic) !== ''
            && trim((string) $draft->tier) !== '' && trim((string) $draft->level) !== ''
            && trim((string) $draft->audience) !== '' && trim((string) $draft->blurb) !== '';
    }
}
