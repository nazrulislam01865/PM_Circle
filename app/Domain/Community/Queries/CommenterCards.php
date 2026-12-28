<?php

namespace App\Domain\Community\Queries;

use App\Domain\Identity\Services\ProfileFieldPrivacy;
use App\Models\User;

/** Name and photo of commenters, limited to what each member lets this viewer see. */
final class CommenterCards
{
    /**
     * @param list<int> $userIds
     * @return array<int,array{name:?string,avatar_path:?string}>
     */
    public static function for(array $userIds, ?User $viewer): array
    {
        return User::query()->whereIn('id', array_unique($userIds))
            ->with('profile:id,user_id,avatar_path,visibility,field_visibility')
            ->get(['id', 'name'])
            ->mapWithKeys(fn (User $member): array => [$member->id => [
                'name' => $member->profile && ProfileFieldPrivacy::visible($member->profile, 'full_name', $viewer, $member->id) ? $member->name : null,
                'avatar_path' => $member->profile && ProfileFieldPrivacy::visible($member->profile, 'profile_photo_url', $viewer, $member->id) ? $member->profile->avatar_path : null,
            ]])->all();
    }
}
