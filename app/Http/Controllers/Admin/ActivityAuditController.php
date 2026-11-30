<?php

namespace App\Http\Controllers\Admin;

use App\Domain\Activity\Queries\MemberActivityFeed;
use App\Http\Controllers\Controller;
use Carbon\CarbonImmutable;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Inertia\Inertia;
use Inertia\Response;
use InvalidArgumentException;

final class ActivityAuditController extends Controller
{
    public function __invoke(Request $request, MemberActivityFeed $feed): Response
    {
        $data = $request->validate([
            'member' => ['nullable', 'integer', 'min:1'],
            'activity_cursor' => ['nullable', 'string', 'max:200'],
        ]);
        $memberId = isset($data['member']) ? (int) $data['member'] : null;
        $events = DB::table('activity_audit_events as e')
            ->leftJoin('users as actor', 'actor.id', '=', 'e.actor_id')
            ->leftJoin('users as member', 'member.id', '=', 'e.member_id')
            ->when($memberId, fn ($query) => $query->where('e.member_id', $memberId))
            ->select(['e.id as id', 'e.event', 'e.actor_id', 'e.member_id', 'e.subject_id', 'e.occurred_at', 'actor.name as actor_name', 'member.name as member_name'])
            ->orderByDesc('id')->cursorPaginate(25, ['*'], 'audit_cursor')->withQueryString()
            ->through(function ($event) {
                $event->occurred_at = CarbonImmutable::parse($event->occurred_at, 'UTC')->toIso8601String();
                return $event;
            });
        try {
            $activity = $memberId ? $feed->page($memberId, cursor: $data['activity_cursor'] ?? null, audit: true) : null;
        } catch (InvalidArgumentException) {
            abort(422, 'Invalid activity cursor.');
        }
        $member = $memberId ? DB::table('users')->where('id', $memberId)->first(['id', 'name']) : null;

        return Inertia::render('admin/ActivityAuditLog', [
            'events' => $events,
            'memberId' => $memberId,
            'memberName' => $member?->name,
            'activity' => $activity,
        ]);
    }
}
