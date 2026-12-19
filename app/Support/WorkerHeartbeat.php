<?php

namespace App\Support;

use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Cache;
use Throwable;

/** Remembers when a queue worker or scheduled command was last alive. Losing a beat never affects the work itself. */
final class WorkerHeartbeat
{
    /** A worker is silent while it runs one long job, so this is longer than any editorial job. */
    private const ALIVE_SECONDS = 240;

    public static function beat(string $names): void
    {
        foreach (array_filter(array_map('trim', explode(',', $names))) as $name) {
            try {
                // An idle worker loops every few seconds; one write per twenty seconds is enough.
                if (Cache::add('worker-heartbeat-recent:'.$name, 1, 20)) {
                    Cache::put('worker-heartbeat:'.$name, now()->getTimestamp(), 86400);
                }
            } catch (Throwable) {
                // Monitoring only.
            }
        }
    }

    public static function alive(string $name): bool
    {
        try {
            $seen = Cache::get('worker-heartbeat:'.$name);
        } catch (Throwable) {
            return false;
        }

        return is_numeric($seen) && Carbon::now()->getTimestamp() - (int) $seen <= self::ALIVE_SECONDS;
    }
}
