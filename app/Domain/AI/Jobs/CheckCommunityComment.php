<?php

namespace App\Domain\AI\Jobs;

use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Queue\Queueable;

/** Compatibility only: drain jobs queued before automated post checking was retired. */
final class CheckCommunityComment implements ShouldQueue
{
    use Queueable;

    public function __construct(public int $commentId, public ?int $revision = null) {}

    public function handle(): void {}
}
