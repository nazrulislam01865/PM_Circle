<?php

namespace App\Domain\AI\Jobs;

use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Queue\Queueable;

/** Compatibility only: drain jobs queued before automated post checking was retired. */
final class CheckCommunityPost implements ShouldQueue
{
    use Queueable;

    public function __construct(public int $postId, public int $version) {}

    public function handle(): void {}
}
