<?php

namespace App\Domain\Billing\Queries;

use Illuminate\Support\Facades\DB;

/** Store stable option IDs in history, while keeping the live positional API compatible. */
final class ModuleAccessHistory
{
    // Existing published matrices and saved drafts predate release access controls.
    // Only add these known opt-ins, never reset existing rows or infer authorization
    // for any future, missing feature. False preserves the pre-upgrade deny state.
    private const RELEASE_OPT_INS = [
        'release_pmp', 'release_resume_ai', 'release_interview_ai', 'release_course_starting_point',
    ];

    public static function withReleaseDefaults(array $matrix): array
    {
        foreach (self::RELEASE_OPT_INS as $key) {
            if (! array_key_exists($key, $matrix)) $matrix[$key] = [false, false, false];
        }
        return $matrix;
    }

    public static function encode(array $matrix): array
    {
        foreach (ModuleAccess::definitions() as $feature) {
            if ($feature['kind'] !== 'options') continue;
            $key = $feature['key'];
            if (! isset($matrix[$key]) || ! is_array($matrix[$key])) continue;
            $matrix[$key] = array_map(fn ($values) => is_array($values)
                ? array_map(fn ($index) => is_int($index) ? ($feature['option_ids'][$index] ?? null) : null, $values)
                : null, $matrix[$key]);
        }
        return $matrix;
    }

    public static function restore(array $snapshot): ?array
    {
        $snapshot = self::withReleaseDefaults($snapshot);
        $matrix = [];
        foreach (ModuleAccess::definitions() as $feature) {
            $key = $feature['key'];
            $values = $snapshot[$key] ?? null;
            if (! is_array($values) || ! array_is_list($values) || count($values) !== 3) return null;
            if ($feature['kind'] === 'options') {
                foreach ($values as &$options) {
                    if (! is_array($options)) return null;
                    $mapped = [];
                    foreach ($options as $id) {
                        $index = array_search($id, $feature['option_ids'], true);
                        if ($index === false) return null;
                        $mapped[] = $index;
                    }
                    $options = $mapped;
                }
                unset($options);
            } elseif (collect($values)->contains(fn ($value) => $feature['kind'] === 'boolean' ? ! is_bool($value) : ! is_int($value))) {
                return null;
            }
            $matrix[$key] = $values;
        }
        return $matrix;
    }

    public static function record(int $revision, array $matrix, ?int $actor, string $source = 'publish'): void
    {
        DB::table('membership_access_revisions')->insert([
            'revision' => $revision, 'snapshot' => json_encode(self::encode($matrix), JSON_THROW_ON_ERROR),
            'actor_id' => $actor, 'source' => $source, 'created_at' => now(),
        ]);
    }

    public static function recent(array $amounts): array
    {
        return DB::table('membership_access_revisions')->orderByDesc('revision')->limit(20)
            ->get(['revision', 'snapshot', 'actor_id', 'source', 'created_at'])->map(function ($row) use ($amounts) {
                $matrix = self::restore(json_decode($row->snapshot, true, 512, JSON_THROW_ON_ERROR));
                if ($matrix !== null) $matrix['tokens'] = $amounts;
                return ['revision' => (int) $row->revision, 'actor_id' => $row->actor_id, 'source' => $row->source,
                    'created_at' => $row->created_at, 'matrix' => $matrix];
            })->all();
    }
}
