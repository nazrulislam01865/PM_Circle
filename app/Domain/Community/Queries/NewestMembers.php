<?php

namespace App\Domain\Community\Queries;

use App\Domain\Identity\Services\ProfileFieldPrivacy;
use App\Models\User;
use Illuminate\Support\Facades\DB;

/** "People to follow": the members who joined most recently, within what the viewer may see. */
final class NewestMembers
{
    private const LIMIT = 5;

    /** @return list<array{id:int,name:string,role:?string,avatar_path:?string,following:bool}> */
    public static function for(?User $viewer): array
    {
        $viewerId = $viewer && ! $viewer->is_admin ? $viewer->id : null;
        $audiences = ProfileFieldPrivacy::profileAudiences($viewer);
        $members = User::query()
            ->where('is_admin', false)->where('status', 'active')->where('onboarding_step', '>=', 3)
            ->when($viewerId, fn ($query) => $query->where('id', '!=', $viewerId))
            ->when(config('pmwaypoint.email_verification_required'), fn ($query) => $query->whereNotNull('email_verified_at'))
            ->whereHas('profile', function ($profile) use ($viewer, $audiences): void {
                $profile->whereIn('visibility', $audiences);
                ProfileFieldPrivacy::restrictPublicDirectoryField($profile, 'full_name', $viewer);
            })
            ->with('profile:id,user_id,role,avatar_path,visibility,field_visibility')
            ->orderByDesc('created_at')->orderByDesc('id')->limit(self::LIMIT)
            ->get(['id', 'name', 'created_at']);
        $followed = $viewerId
            ? DB::table('member_follows')->where('follower_id', $viewerId)->whereIn('followed_id', $members->modelKeys())->pluck('followed_id')->flip()
            : collect();

        return $members->map(fn (User $member): array => [
            'id' => $member->id,
            'name' => $member->name,
            'role' => ProfileFieldPrivacy::visible($member->profile, 'current_job_title', $viewer, $member->id) ? $member->profile->role : null,
            'avatar_path' => ProfileFieldPrivacy::visible($member->profile, 'profile_photo_url', $viewer, $member->id) ? $member->profile->avatar_path : null,
            'following' => $followed->has($member->id),
        ])->values()->all();
    }
}
