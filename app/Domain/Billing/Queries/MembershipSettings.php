<?php

namespace App\Domain\Billing\Queries;

use App\Support\RequestMemo;
use Illuminate\Support\Facades\DB;

final class MembershipSettings
{
    public const KEYS = ['signup', 'switching', 'admin_grants', 'notifications'];

    public static function defaults(): array
    {
        $demo = app()->environment(['local', 'testing']) && (bool) config('pmwaypoint.temporary_paid_access_enabled', false);
        return [
            'signup' => $demo || (bool) config('pmwaypoint.self_service_complimentary_access_enabled', false),
            'switching' => $demo || (bool) config('pmwaypoint.self_service_complimentary_switching_enabled', false),
            'admin_grants' => (bool) config('pmwaypoint.admin_complimentary_grants_enabled', true),
            'notifications' => (bool) config('pmwaypoint.membership_notifications_enabled', true),
        ];
    }

    public static function snapshot(bool $lock = false): array
    {
        $read = fn () => DB::table('membership_module_access')->useWritePdo()->where('id', 1);
        // Only writes take a shared policy lock, before the member lock. Policy changes
        // serialize with grant operations; ordinary entitlement reads never touch this row.
        $row = $lock ? $read()->sharedLock()->first(['operational_settings', 'settings_revision'])
            : RequestMemo::remember('membership.operational_settings', fn () => $read()->first(['operational_settings', 'settings_revision']));
        $stored = $row?->operational_settings ? json_decode($row->operational_settings, true, 512, JSON_THROW_ON_ERROR) : [];
        $values = array_replace(self::defaults(), array_intersect_key($stored, array_flip(self::KEYS)));
        if (\App\Domain\Billing\Policies\FreeRelease::active()) {
            $values['signup'] = $values['switching'] = false;
        }

        return ['revision' => (int) ($row?->settings_revision ?? 0), 'values' => $values];
    }

    public static function enabled(string $key, bool $lock = false): bool
    {
        return (bool) (self::snapshot($lock)['values'][$key] ?? false);
    }

    public static function forget(): void
    {
        RequestMemo::forget('membership.operational_settings');
    }
}
