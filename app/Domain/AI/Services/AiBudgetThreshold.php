<?php

namespace App\Domain\AI\Services;

use App\Models\User;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Str;
use Throwable;

/** One administrator notice per budget, period and threshold; never include request content or credentials. */
final class AiBudgetThreshold
{
    public static function onReservation(string $scope, string $period, ?float $limit, float $before, float $after): void
    {
        $percent = (int) config('pm-ai.budget_alert_percent', 80);
        if ($limit === null || $limit <= 0 || $percent < 1 || $percent > 100) {
            return;
        }
        $threshold = $limit * $percent / 100;
        if ($before >= $threshold || $after < $threshold) {
            return;
        }

        DB::afterCommit(static function () use ($scope, $period, $percent): void {
            try {
                $eventKey = 'ai-budget:'.hash('sha256', $scope.'|'.$period.'|'.$percent);
                $data = json_encode([
                    'message' => "AI budget ({$scope}) reached {$percent}% for the period starting {$period} UTC.",
                    'url' => '/admin/ai/workspace/health',
                ], JSON_THROW_ON_ERROR);
                User::query()->where('is_admin', true)->where('status', 'active')->whereNotNull('email_verified_at')
                    ->where(fn ($q) => $q->whereNull('admin_role_id')->orWhereHas('adminRole', fn ($role) => $role->where('is_system', true)))
                    ->select('id')->chunkById(100, static function ($admins) use ($eventKey, $data) {
                        $rows = $admins->map(fn ($admin) => [
                            'id' => (string) Str::uuid(), 'type' => 'ai_health', 'notifiable_type' => User::class,
                            'notifiable_id' => $admin->id, 'event_key' => $eventKey, 'data' => $data,
                            'created_at' => now(), 'updated_at' => now(),
                        ])->all();
                        DB::table('notifications')->insertOrIgnore($rows);
                    });
            } catch (Throwable) {
                // Alert infrastructure must never change financial settlement or expose upstream data.
                Log::warning('AI budget threshold notification could not be recorded.');
            }
        });
    }
}
