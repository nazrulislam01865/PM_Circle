<?php

namespace App\Jobs;

use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Queue\Queueable;

/** Compatibility only: drain jobs queued before automated post checking was retired. */
final class CheckLessonContribution implements ShouldQueue
{
    use Queueable;

    public function __construct(public string $kind, public int $id, public string $version) {}

    public function handle(): void {}
}
