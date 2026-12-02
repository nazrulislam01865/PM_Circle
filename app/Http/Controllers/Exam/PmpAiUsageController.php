<?php

namespace App\Http\Controllers\Exam;

use App\Domain\AI\Services\MemberAiUsage;
use App\Domain\Billing\Queries\CurrentMemberPlan;
use App\Http\Controllers\Controller;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

final class PmpAiUsageController extends Controller
{
    public function __invoke(Request $request, CurrentMemberPlan $plans, MemberAiUsage $usage): JsonResponse
    {
        abort_unless(\App\Domain\Billing\Queries\MemberFeatureAccess::allowsExamSimulator($plans->code($request->user())), 403);

        return response()->json($usage->summary($request->user()))
            ->header('Cache-Control', 'private, no-store');
    }
}
