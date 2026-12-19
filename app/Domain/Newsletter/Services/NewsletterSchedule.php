<?php

namespace App\Domain\Newsletter\Services;

use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\DB;

/** Turn the schedule settings into concrete publication slots. */
final class NewsletterSchedule
{
    /** @return list<CarbonImmutable> UTC slots in the half-open window ($from, $to]. */
    public static function between(array $settings, CarbonImmutable $from, CarbonImmutable $to): array
    {
        $zone = $settings['timezone'];
        $slots = [];
        for ($day = $from->setTimezone($zone)->startOfDay(); $day <= $to->setTimezone($zone); $day = $day->addDay()) {
            $date = $day->format('Y-m-d');
            $chosen = $settings['schedule_type'] === 'dates' ? in_array($date, $settings['dates'], true) : in_array($day->dayOfWeekIso, $settings['weekdays'], true);
            if (! $chosen) {
                continue;
            }
            foreach ($settings['times'] as $time) {
                $slot = CarbonImmutable::createFromFormat('!Y-m-d H:i', $date.' '.$time, $zone);
                // A clock change can remove a local time; skip it rather than publish at a shifted hour.
                if ($slot === null || $slot->format('Y-m-d H:i') !== $date.' '.$time) {
                    continue;
                }
                if ($slot > $from && $slot <= $to) {
                    $slots[] = $slot->utc();
                }
            }
        }
        usort($slots, static fn ($a, $b) => $a <=> $b);

        return $slots;
    }

    public static function next(array $settings, ?CarbonImmutable $from = null): ?CarbonImmutable
    {
        $from ??= CarbonImmutable::now();
        $days = 8;
        if ($settings['schedule_type'] === 'dates') {
            if (! $settings['dates']) {
                return null;
            }
            $days = max(1, (int) ceil($from->diffInDays(CarbonImmutable::parse(max($settings['dates']), $settings['timezone'])->addDay(), false)));
        }

        return self::between($settings, $from, $from->addDays(min(800, $days)))[0] ?? null;
    }

    public static function key(CarbonImmutable $slot): string
    {
        return 'auto:'.$slot->utc()->format('Y-m-d\TH:i');
    }

    /** Published and scheduled issues on one local day, for the shared Auto + Manual cap. */
    public static function postsOn(array $settings, CarbonImmutable $moment, ?int $except = null): int
    {
        $start = $moment->setTimezone($settings['timezone'])->startOfDay();
        $range = [$start->utc()->toDateTimeString(), $start->addDay()->subSecond()->utc()->toDateTimeString()];

        return DB::table('newsletter_issues')->when($except, fn ($query) => $query->where('id', '!=', $except))
            ->where(fn ($query) => $query->where(fn ($q) => $q->where('status', 'published')->whereBetween('published_at', $range))
                ->orWhere(fn ($q) => $q->where('status', 'approved')->whereBetween('publication_at', $range)))->count();
    }
}
