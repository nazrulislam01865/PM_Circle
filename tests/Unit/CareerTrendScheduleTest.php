<?php

namespace Tests\Unit;

use App\Domain\Careers\Services\CareerTrendSchedule;
use DateTimeImmutable;
use PHPUnit\Framework\TestCase;

final class CareerTrendScheduleTest extends TestCase
{
    public function test_weekly_due_slot_and_expired_window(): void
    {
        $settings = ['timezone' => 'Asia/Dhaka', 'frequency' => 'weekly', 'publish_day' => '0', 'publish_time' => '09:00', 'lead_hours' => '24'];
        self::assertNull(CareerTrendSchedule::due($settings, new DateTimeImmutable('2026-11-28T02:59:00Z')));
        $slot = CareerTrendSchedule::due($settings, new DateTimeImmutable('2026-11-28T03:00:00Z'));
        self::assertSame('2026-11-29T09:00:00+06:00', $slot?->format(DATE_ATOM));
        self::assertSame('trend-scheduled:2026-11-29', CareerTrendSchedule::slot($slot));
        self::assertSame('trend-scheduled:2026-11-29', CareerTrendSchedule::slot(CareerTrendSchedule::due($settings, new DateTimeImmutable('2026-11-28T03:15:00Z'))));
        self::assertNull(CareerTrendSchedule::due($settings, new DateTimeImmutable('2026-11-29T03:00:00Z')));
    }

    public function test_daily_slots_and_selected_timezone(): void
    {
        $settings = ['timezone' => 'Asia/Kolkata', 'frequency' => 'daily', 'publish_day' => '0', 'publish_time' => '09:00', 'lead_hours' => '12'];
        self::assertNull(CareerTrendSchedule::due($settings, new DateTimeImmutable('2026-12-03T15:29:00Z')));
        self::assertSame('2026-12-04T09:00:00+05:30', CareerTrendSchedule::due($settings, new DateTimeImmutable('2026-12-03T15:30:00Z'))?->format(DATE_ATOM));
        self::assertSame('2026-12-05T09:00:00+05:30', CareerTrendSchedule::due($settings, new DateTimeImmutable('2026-12-04T15:30:00Z'))?->format(DATE_ATOM));
    }
}
