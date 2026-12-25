<?php

namespace App\Domain\Learning\AiCourses\Jobs;

use App\Domain\Learning\AiCourses\CourseGenerationService;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Queue\Queueable;
use Throwable;

/** Runs one queued course outline job. Paid work is never replayed by the queue; retries are explicit admin actions. */
final class GenerateCourseOutline implements ShouldQueue
{
    use Queueable;

    public int $tries = 1;

    public int $timeout = 170;

    public function __construct(public readonly int $jobId) {}

    public function handle(CourseGenerationService $generation): void
    {
        $generation->runOutline($this->jobId);
    }

    public function failed(?Throwable $failure): void
    {
        CourseGenerationService::interrupted($this->jobId);
    }
}
