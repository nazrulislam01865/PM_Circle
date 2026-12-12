<?php

namespace App\Domain\Billing\Queries;

use App\Domain\AI\Services\MemberAiUsage;
use App\Models\User;
use Illuminate\Support\Facades\DB;

final class MemberPlanUsage
{
    public function forMember(User $user): array
    {
        $plan = app(CurrentMemberPlan::class)->details($user);
        $plan['next_term_at'] = $plan['source'] === 'subscription' ? DB::table('subscriptions')
            ->where('user_id', $user->id)->whereIn('status', ['active', 'cancel_at_term_end'])
            ->where('starts_at', '>=', $plan['ends_at'])->where('ends_at', '>', now())->min('starts_at') : null;
        $access = app(MemberFeatureAccess::class)->forPlan($plan['code']);
        $credits = app(MemberAiUsage::class)->summary($user);
        return [
            'plan' => $plan, 'access' => $access, 'refillEligible' => ModuleAccess::refill($plan), 'creditUsage' => $credits,
            'usage' => $credits['activity'], 'periodStart' => $credits['periodStart'], 'periodEnd' => $credits['periodEnd'],
            'credits' => ['available' => $credits['remaining'], 'reserved' => $credits['reserved']],
            'interviewSessions' => DB::table('interview_sessions')->where('user_id', $user->id)->where('status', 'completed')->count(),
            'interviewEnabled' => $access['interview'] && (bool) config('pm-interview.enabled'),
            'examAttempts' => DB::table('pmp_exam_attempts')->where('user_id', $user->id)->where('status', 'completed')->count(),
        ];
    }
}
