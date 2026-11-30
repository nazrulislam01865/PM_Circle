<?php

namespace App\Http\Controllers\Account;

use App\Domain\Activity\Queries\MemberActivityFeed;
use App\Domain\Activity\Services\ActivityAudit;
use App\Http\Controllers\Controller;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;
use Inertia\Inertia;
use Inertia\Response;
use InvalidArgumentException;

final class ActivityLogController extends Controller
{
    public function index(Request $request, MemberActivityFeed $feed): Response
    {
        abort_unless(\App\Domain\Billing\Queries\MemberFeatureAccess::allows(app(\App\Domain\Billing\Queries\CurrentMemberPlan::class)->code($request->user()), 'plus'), 403);
        $filters = $this->filters($request);
        return Inertia::render('account/ActivityLog', [
            'filters' => $filters,
            'activity' => $feed->page((int) $request->user()->id, ...array_values($filters)),
        ]);
    }

    public function entries(Request $request, MemberActivityFeed $feed): JsonResponse
    {
        abort_unless(\App\Domain\Billing\Queries\MemberFeatureAccess::allows(app(\App\Domain\Billing\Queries\CurrentMemberPlan::class)->code($request->user()), 'plus'), 403);
        $filters = $this->filters($request);
        $request->validate(['cursor' => ['required', 'string', 'max:200']]);
        try {
            $result = $feed->page((int) $request->user()->id, ...array_values($filters), cursor: $request->query('cursor'));
        } catch (InvalidArgumentException) {
            abort(422, 'Invalid activity cursor.');
        }
        return response()->json($result);
    }

    public function clear(Request $request, ActivityAudit $audit, MemberActivityFeed $feed): JsonResponse
    {
        abort_unless(\App\Domain\Billing\Queries\MemberFeatureAccess::allows(app(\App\Domain\Billing\Queries\CurrentMemberPlan::class)->code($request->user()), 'plus'), 403);
        $data = $request->validate([
            'confirmation' => ['required', 'string', Rule::in(['CLEAR'])],
            'request_id' => ['required', 'uuid'],
        ]);
        $memberId = (int) $request->user()->id;
        $audit->clear($memberId, $data['request_id']);

        return response()->json([
            'message' => 'Activity history cleared from your view.',
            'activity' => $feed->page($memberId),
        ]);
    }

    private function filters(Request $request): array
    {
        $input = $request->validate([
            'type' => ['sometimes', Rule::in(MemberActivityFeed::TYPES)],
            'range' => ['sometimes', Rule::in(MemberActivityFeed::RANGES)],
            'sort' => ['sometimes', Rule::in(['newest', 'oldest'])],
        ]);
        return [
            'type' => $input['type'] ?? 'all',
            'range' => $input['range'] ?? 'all',
            'sort' => $input['sort'] ?? 'newest',
        ];
    }
}
