<?php

namespace App\Support\Admin;

use App\Models\HomePageContent;
use Carbon\CarbonImmutable;

final class LaunchSettings
{
    public const KEY = 'coming_soon_launch';

    public const TIMEZONE = 'Asia/Dhaka';

    public static function launchAt(): CarbonImmutable
    {
        // One indexed lookup, no polling or cache invalidation delay after an admin edit.
        $record = HomePageContent::query()->useWritePdo()->where('key', self::KEY)->first(['content']);

        return CarbonImmutable::parse($record?->content['launch_at'] ?? config('launch.launch_at'))
            ->setTimezone(self::TIMEZONE);
    }
}
