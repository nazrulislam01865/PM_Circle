<?php

namespace App\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Models\User;
use App\Support\Admin\StaffAccess;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;

/** A moderator pauses a member's posting, or suspends and restores the whole account. */
final class MemberAccessController extends Controller
{
    private const EVENTS = ['suspend' => 'member_suspended', 'restore' => 'member_restored', 'restrict' => 'member_restricted', 'unrestrict' => 'restriction_lifted'];

    public function __invoke(Request $request, User $member): RedirectResponse
    {
        $data = $request->validate(['action' => ['required', Rule::in(array_keys(self::EVENTS))], 'days' => ['required_if:action,restrict', 'integer', 'min:1', 'max:90']]);
        $action = $data['action'];
        // Suspending blocks sign-in, so it needs the stronger moderation permission.
        abort_if(in_array($action, ['suspend', 'restore'], true) && ! StaffAccess::allows($request->user(), 'moderation.delete'), 403);
        abort_if($member->is_admin, 403, 'Staff accounts are managed under Staff Users.');
        abort_if($action === 'restore' && $member->status !== 'suspended', 409);
        abort_if($action === 'suspend' && $member->status !== 'active', 409);

        DB::transaction(function () use ($request, $member, $data, $action): void {
            if ($action === 'suspend') {
                $member->forceFill(['status' => 'suspended', 'remember_token' => Str::random(60)])->save();
                if (config('session.driver') === 'database') DB::table(config('session.table', 'sessions'))->where('user_id', $member->id)->delete();
            } elseif ($action === 'restore') {
                $member->forceFill(['status' => 'active'])->save();
            } else {
                DB::table('post_check_restrictions')->upsert([[
                    'user_id' => $member->id, 'blocked_until' => $action === 'restrict' ? now()->addDays((int) $data['days']) : now(),
                    'created_at' => now(), 'updated_at' => now(),
                ]], ['user_id'], ['blocked_until', 'updated_at']);
            }
            DB::table('activity_audit_events')->insert([
                'actor_id' => $request->user()->id, 'member_id' => $member->id, 'event' => self::EVENTS[$action], 'occurred_at' => now(),
            ]);
        });

        return back()->with('status', 'Member access updated.');
    }
}
