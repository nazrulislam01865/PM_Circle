<?php

namespace App\Jobs\Interview;

use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Queue\Queueable;

/** Kept only so previously serialized legacy jobs can be safely discarded. */
final class EvaluateInterviewAnswer implements ShouldQueue
{
    use Queueable;

    public function __construct(public readonly int $answerId) {}

    public function handle(): void {}
}
