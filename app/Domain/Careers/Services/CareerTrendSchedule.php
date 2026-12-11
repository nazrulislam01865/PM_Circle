<?php

namespace App\Domain\Careers\Services;

use DateTimeImmutable;
use DateTimeInterface;
use DateTimeZone;

final class CareerTrendSchedule
{
    /** Latest due generation slot; never generate after its publication time. */
    public static function due(array $settings, DateTimeInterface $now): ?DateTimeImmutable
    {
        $clock = DateTimeImmutable::createFromInterface($now)->setTimezone(new DateTimeZone($settings['timezone']));
        $lead = (int) $settings['lead_hours'];
        $anchor = $clock->modify("+{$lead} hours");
        [$hour, $minute] = array_map('intval', explode(':', $settings['publish_time']));
        $daily = $settings['frequency'] === 'daily';
        $days = $daily ? 0 : ((int) $anchor->format('w') - (int) $settings['publish_day'] + 7) % 7;
        $publish = $anchor->modify("-{$days} days")->setTime($hour, $minute);
        if ($publish > $anchor) {
            $publish = $publish->modify($daily ? '-1 day' : '-7 days');
        }
        return $publish > $clock ? $publish : null;
    }

    public static function slots(array $settings, DateTimeInterface $publication): array
    {
        $count = $settings['frequency'] === 'daily' ? max(1, min(3, (int) ($settings['articles_per_day'] ?? 1))) : 1;
        return array_map(fn (int $index) => self::slot($publication, $index), range(1, $count));
    }

    public static function slot(DateTimeInterface $publication, int $index = 1): string
    {
        return 'trend-scheduled:'.$publication->format('Y-m-d').($index > 1 ? ':'.$index : '');
    }
}
