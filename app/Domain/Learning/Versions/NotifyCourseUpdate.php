<?php

namespace App\Domain\Learning\Versions;

use App\Domain\Notifications\ActivityNotifier;
use App\Models\LearningCourse;
use App\Models\LearningCourseVersion;
use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Bus\Dispatchable;
use Illuminate\Queue\InteractsWithQueue;
use Illuminate\Support\Facades\DB;

/** One notification per learner and published update. Running it twice sends nothing twice. */
final class NotifyCourseUpdate implements ShouldQueue
{
    use Dispatchable, InteractsWithQueue, Queueable;

    public int $tries = 3;

    public int $timeout = 600;

    public function __construct(public readonly int $versionId) {}

    public function handle(ActivityNotifier $notifier): void
    {
        $version = LearningCourseVersion::query()->find($this->versionId, ['id', 'course_id', 'version', 'changes', 'published_at']);
        $course = $version ? LearningCourse::query()->find($version->course_id, ['id', 'slug', 'title', 'is_published']) : null;
        if (! $version || ! $course?->is_published) return;
        $summary = CourseNews::sentence($version->changes['counts'] ?? []);
        DB::table('learning_demo_course_enrollments')->where('course_slug', $course->slug)->where('created_at', '<=', $version->published_at)
            ->orderBy('id')->select(['id', 'user_id'])->chunkById(200, function ($rows) use ($notifier, $course, $version, $summary): void {
                foreach ($rows as $row) {
                    $notifier->forCourseUpdate((int) $row->user_id, $course->id, $version->version, $course->title, $summary, $course->slug);
                }
            });
    }
}
