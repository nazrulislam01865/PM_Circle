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

    /** All due publication slots, ordered by date/time, within the existing draft lead window. */
    public static function dueSlots(array $settings, DateTimeInterface $now): array
    {
        if (empty($settings['custom_schedule'])) {
            $publication = self::due($settings, $now);
            return $publication ? array_fill_keys(self::slots($settings, $publication), $publication) : [];
        }
        $clock = DateTimeImmutable::createFromInterface($now)->setTimezone(new DateTimeZone($settings['timezone']));
        $anchor = $clock->modify('+'.(int) $settings['lead_hours'].' hours');
        $times = array_values(array_unique($settings['publish_times']));
        sort($times, SORT_STRING);
        $slots = [];
        for ($day = $clock->setTime(0, 0); $day <= $anchor; $day = $day->modify('+1 day')) {
            if ($settings['frequency'] === 'weekly' && ! in_array($day->format('w'), $settings['publish_days'], true)) continue;
            foreach ($times as $index => $time) {
                [$hour, $minute] = array_map('intval', explode(':', $time));
                $publication = $day->setTime($hour, $minute);
                if ($publication > $clock && $publication <= $anchor) {
                    // Retain date/index identity used by existing drafts, including after a time edit.
                    $slots[self::slot($publication, $index + 1)] = $publication;
                }
            }
        }
        return $slots;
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
