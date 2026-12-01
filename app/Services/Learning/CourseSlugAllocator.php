<?php

namespace App\Services\Learning;

use App\Models\LearningCourse;

/** Keep historical course links reserved: enrollments and saves use the slug. */
final class CourseSlugAllocator
{
    /**
     * @param  list<string>  $baseSlugs  Validated, canonical slugs.
     * @return array<string, string|null> Null indicates an active duplicate.
     */
    public function available(array $baseSlugs): array
    {
        $baseSlugs = array_map('strval', $baseSlugs);
        $prefixes = [];
        foreach ($baseSlugs as $base) {
            $prefixes[$base] = self::revisionPrefix($base);
        }

        // One bounded lookup for the entire batch, including archived links.
        $records = LearningCourse::withTrashed()->where(function ($query) use ($baseSlugs, $prefixes): void {
            $query->whereIn('slug', $baseSlugs);
            foreach ($prefixes as $prefix) {
                $query->orWhere('slug', 'like', $prefix.'%');
            }
        })->get(['slug', 'deleted_at']);

        $available = [];
        foreach ($prefixes as $base => $prefix) {
            $base = (string) $base;
            $family = $records->filter(fn (LearningCourse $course) => $course->slug === $base || str_starts_with($course->slug, $prefix));
            if ($family->contains(fn (LearningCourse $course) => ! $course->trashed())) {
                $available[$base] = null;
                continue;
            }
            if ($family->isEmpty()) {
                $available[$base] = $base;
                continue;
            }

            $reserved = $family->pluck('slug')->flip();
            $version = 2;
            while ($reserved->has($prefix.$version)) {
                $version++;
            }
            $available[$base] = $prefix.$version;
        }

        return $available;
    }

    private static function revisionPrefix(string $base): string
    {
        // Str::slug never generates a double hyphen. Reserve that separator
        // for re-imports and leave room for the revision within 100 bytes.
        $stem = strlen($base) <= 76 ? $base : substr($base, 0, 43).'-'.substr(hash('sha256', $base), 0, 32);

        return $stem.'--reimport-';
    }
}
