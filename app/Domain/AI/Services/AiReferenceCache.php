<?php

namespace App\Domain\AI\Services;

use App\Models\LearningCourse;
use App\Services\Learning\CourseLessonProgress;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Throwable;

/** Cache only server-owned reference material, never member messages or AI answers. */
final class AiReferenceCache
{
    public static function enabled(): bool
    {
        $driver = config('cache.stores.'.config('cache.default').'.driver');
        return $driver === 'redis' || ($driver === 'array' && app()->environment('testing'));
    }

    public static function prompt(string $feature, int $version): ?object
    {
        $load = static fn () => DB::table('ai_prompt_versions')->where('feature_code', $feature)
            ->where('version', $version)->whereNotNull('published_at')->first(['template']);
        // Never publish uncommitted prompt rows to a shared cache. Published versions are immutable.
        if (! self::enabled() || DB::connection()->transactionLevel() > 0) return $load();
        $key = 'pm:ai-reference:prompt:v1:'.hash('sha256', $feature.'|'.$version);
        $cached = self::read($key);
        if (is_string($cached)) return (object) ['template' => $cached];
        $prompt = $load();
        if ($prompt && is_string($prompt->template)) self::write($key, $prompt->template, 300);
        return $prompt;
    }

    /** Caller must authorize the current course and member before lookup. */
    public static function lessons(LearningCourse $course, CourseLessonProgress $progress): array
    {
        // The full source fingerprint includes nested sections, practice and cue-card changes
        // even when the legacy lesson key or second-resolution timestamp is unchanged.
        $raw = $course->getRawOriginal('lessons');
        if (! self::enabled() || (! app()->environment('testing') && DB::connection()->transactionLevel() > 0) || ! is_string($raw) || strlen($raw) > 524288) return $progress->lessons($course);
        $key = 'pm:ai-reference:lessons:v1:'.$course->id.':'.hash('sha256', $raw);
        $cached = self::read($key);
        if (is_array($cached)) return $cached;
        $lessons = $progress->lessons($course);
        self::write($key, $lessons, 900);
        return $lessons;
    }

    private static function read(string $key): mixed
    {
        try { return Cache::get($key); } catch (Throwable) { return null; }
    }

    private static function write(string $key, mixed $value, int $seconds): void
    {
        try { Cache::put($key, $value, $seconds); } catch (Throwable) { /* Cache is an optional optimization. */ }
    }
}
