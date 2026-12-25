<?php

namespace App\Domain\Learning\AiCourses\Jobs;

use App\Domain\Learning\AiCourses\CourseGenerationService;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Queue\Queueable;
use Throwable;

/**
 * Drafts one lesson of a course lesson job, then queues itself for the next pending lesson.
 * The queue never replays a run. The service itself may ask the model once more when an answer
 * was received but not in the course format, and skips a lesson it cannot draft so the rest continue.
 */
final class DraftCourseLessons implements ShouldQueue
{
    use Queueable;

    public int $tries = 1;

    /** One provider call (course_authoring_timeout_seconds, max 60 s) plus both safety checks. */
    public int $timeout = 170;

    /**
     * @param  int  $retry  format retries already used for the current lesson
     * @param  list<int>  $skipped  lessons this job gave up on; they stay "Not generated"
     * @param  array{status: string, code: string}|null  $outcome  the failure the job finishes with when lessons were skipped
     */
    public function __construct(
        public readonly int $jobId,
        public readonly bool $continuation = false,
        public readonly int $retry = 0,
        public readonly array $skipped = [],
        public readonly ?array $outcome = null,
    ) {}

    public function handle(CourseGenerationService $generation): void
    {
        $generation->runLessons($this->jobId, $this->continuation, $this->retry, $this->skipped, $this->outcome);
    }

    public function failed(?Throwable $failure): void
    {
        CourseGenerationService::interrupted($this->jobId);
    }
}
