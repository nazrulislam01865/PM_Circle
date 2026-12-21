<?php

namespace App\Domain\DailyChallenge\Services;

use App\Domain\Billing\Queries\ModuleAccess;
use App\Models\Scenario;
use App\Models\ScenarioResponse;
use App\Models\User;
use Carbon\CarbonInterface;
use Illuminate\Support\Facades\DB;

final class GrowthChallengeRead
{
    /** One query for the visible week, independent of library filters and pagination. */
    public static function week(?int $viewerId = null): array
    {
        $today = now('Asia/Dhaka')->startOfDay();
        $start = $today->copy()->startOfWeek(CarbonInterface::SUNDAY);
        $end = $start->copy()->addDays(7);
        $rows = Scenario::query()->select(['id', 'slug', 'daily_slot', 'published_at'])
            ->when($viewerId, fn ($q) => $q->withExists(['responses as completed' => fn ($r) => $r->whereNull('parent_id')->where('user_id', $viewerId)]))
            ->whereIn('status', ['published', 'closed'])->where('published_at', '<=', now())
            ->where(fn ($q) => $q->whereBetween('daily_slot', [$start->toDateString(), $today->toDateString()])
                ->orWhere(fn ($manual) => $manual->whereNull('daily_slot')->where('published_at', '>=', $start->copy()->utc())
                    ->where('published_at', '<', $end->copy()->utc())))
            ->latest('published_at')->orderByDesc('id')->get()
            ->groupBy(fn ($s) => $s->daily_slot ?: $s->published_at->setTimezone('Asia/Dhaka')->toDateString());
        $week = [];
        for ($i = 0; $i < 7; $i++) {
            $day = $start->copy()->addDays($i);
            $scenario = $rows->get($day->toDateString())?->first();
            $week[] = ['date' => $day->toDateString(), 'weekday' => $day->format('D'), 'number' => $day->day,
                'today' => $day->equalTo($today), 'slug' => $scenario?->slug, 'completed' => (bool) $scenario?->completed];
        }

        return $week;
    }

    /** Private aggregate. Historical answers from the same challenge count once. */
    public static function progress(User $viewer): array
    {
        $base = ScenarioResponse::query()->where('user_id', $viewer->id)->whereNull('parent_id')
            ->whereHas('scenario', fn ($q) => $q->whereIn('status', ['published', 'closed'])->where('published_at', '<=', now()));
        $allowed = ModuleAccess::memberEnabled($viewer, 'daily_history');
        $count = (clone $base)->distinct()->count('scenario_id');
        $average = $allowed ? (clone $base)->avg('ai_score') : null;
        $date = DB::getDriverName() === 'pgsql'
            ? "(created_at + interval '6 hours')::date"
            : "date(created_at, '+6 hours')";
        $streak = 0;
        $target = now('Asia/Dhaka')->startOfDay();
        // Distinct dates only; stop at the first gap, not all answer bodies.
        foreach ((clone $base)->selectRaw("$date AS day")->distinct()->orderByDesc('day')->cursor() as $item) {
            if (! $streak && $item->day === $target->copy()->subDay()->toDateString()) {
                $target->subDay();
            }
            if ($item->day !== $target->toDateString()) {
                break;
            }
            $streak++;
            $target->subDay();
        }

        return ['completed' => (int) $count, 'average' => $average === null ? null : round((float) $average, 1), 'streak' => $streak];
    }
}
