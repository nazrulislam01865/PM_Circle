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
        return CarbonImmutable::parse(self::configuredLaunchAt())->setTimezone(self::TIMEZONE);
    }

    public static function announcedLaunchAt(): ?CarbonImmutable
    {
        $value = self::configuredLaunchAt();
        if (! is_string($value) || trim($value) === '') {
            return null;
        }

        try {
            return CarbonImmutable::parse($value)->setTimezone(self::TIMEZONE);
        } catch (\Carbon\Exceptions\InvalidFormatException) {
            return null;
        }
    }

    private static function configuredLaunchAt(): mixed
    {
        // One indexed lookup, no polling or cache invalidation delay after an admin edit.
        $record = HomePageContent::query()->useWritePdo()->where('key', self::KEY)->first(['content']);

        return $record?->content['launch_at'] ?? config('launch.launch_at');
    }
}
