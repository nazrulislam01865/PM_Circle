<?php

namespace App\Domain\Learning\AiCourses;

use App\Models\AiCourseDraft;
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
            // Serialise creation so concurrent requests cannot pass the draft limit together.
            AiCourseSettings::query()->whereKey($settings->id)->lockForUpdate()->first();
            if (AiCourseDraft::query()->count() >= AiCourseOptions::MAX_DRAFTS) {
                throw ValidationException::withMessages(['draft' => 'Discard an unused draft before creating another one.']);
            }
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
                'uuid' => (string) Str::uuid(), 'created_by' => $user->id, 'cover_required' => (bool) $settings->cover_enabled,
                'title' => trim((string) $data['title']), 'topic' => trim((string) $data['topic']),
                'tier' => $data['tier'], 'level' => $data['level'],
                'audience' => trim((string) $data['audience']), 'blurb' => trim((string) $data['blurb']),
                'brief' => [
                    'language' => $language, 'mode' => $data['mode'], 'goals' => AiCourseOptions::lines($data['goals'] ?? ''),
                    'minutes' => $minutes, 'count' => $count,
                    'prerequisites' => trim((string) ($data['prerequisites'] ?? '')), 'context' => trim((string) ($data['context'] ?? '')),
                    'tone' => (string) $data['tone'], 'references' => AiCourseOptions::lines($data['references'] ?? ''),
                    'constraints' => trim((string) ($data['constraints'] ?? '')), 'visual' => (string) $data['visual'],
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
     * @param  array<string, mixed>  $values  validated brief fields: title, topic, tier, level, audience, blurb
     * @return string|null a warning when the edit removed review progress
     */
    public function update(AiCourseDraft $draft, array $values): ?string
    {
        $values = array_map(fn ($value): string => trim((string) $value), $values);
        $changed = array_filter($values, fn (string $value, string $key): bool => $draft->getAttribute($key) !== $value, ARRAY_FILTER_USE_BOTH);
        if ($changed === []) {
            return null;
        }
        $draft->forceFill($changed)->save();
        $stage = $draft->lessons()->whereNotNull('content')->exists() ? 'lessons' : 'draft';

        return CourseStage::move($draft, $stage);
    }

    public static function complete(AiCourseDraft $draft): bool
    {
        return trim((string) $draft->title) !== '' && trim((string) $draft->topic) !== ''
            && trim((string) $draft->tier) !== '' && trim((string) $draft->level) !== ''
            && trim((string) $draft->audience) !== '' && trim((string) $draft->blurb) !== '';
    }
}
