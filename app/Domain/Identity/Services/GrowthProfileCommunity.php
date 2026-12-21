<?php

namespace App\Domain\Identity\Services;

use App\Models\User;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Support\Facades\DB;

/** Bounded public projections. Never serialize the follow record, account, badge snapshot, or scores. */
final class GrowthProfileCommunity
{
    private function people(?User $viewer): Builder
    {
        return User::query()->where('status', 'active')->where('is_admin', false)
            ->when(config('pmwaypoint.email_verification_required'), fn($q)=>$q->whereNotNull('email_verified_at'))->whereHas('profile', fn ($p) => $p->whereIn('visibility', ProfileFieldPrivacy::profileAudiences($viewer)))
            ->select(['id', 'name','account_preferences'])->when($viewer,fn($query)=>$query->selectSub(DB::table('member_follows')->selectRaw('count(*)')->whereColumn('followed_id','users.id')->where('follower_id',$viewer->id),'growth_following'))->with('profile:id,user_id,role,visibility,field_visibility');
    }

    private function card(User $user, ?User $viewer): array
    {
        return [
            'id' => $user->id,
            'name' => ProfileFieldPrivacy::visible($user->profile, 'full_name', $viewer, $user->id) ? $user->name : 'PMwaypoint member',
            'following' => (bool) $user->growth_following,
            'canFollow' => $viewer?->id !== $user->id && ($user->account_preferences['follow'] ?? null) !== 'No one',
            'role' => ProfileFieldPrivacy::visible($user->profile, 'current_job_title', $viewer, $user->id) ? $user->profile->role : null,
        ];
    }

    public function network(User $target, ?User $viewer, bool $ownerScope, ?string $kind, int $page): array
    {
        // Both the profile owner and the other participant must allow a public relationship.
        $base = $this->people($viewer)->when(! $ownerScope, fn ($q) => $q->whereHas('profile', function ($p) use ($viewer) {
            $levels = in_array('members_only', ProfileFieldPrivacy::profileAudiences($viewer), true) ? ['public', 'community'] : ['public'];
            $p->whereIn('field_visibility->connections', $levels);
        }));
        $direction = fn (string $type) => (clone $base)->whereIn('id', DB::table('member_follows')
            ->where($type === 'followers' ? 'followed_id' : 'follower_id', $target->id)
            ->select($type === 'followers' ? 'follower_id' : 'followed_id'));
        $counts = ['followers' => $direction('followers')->count(), 'following' => $direction('following')->count()];
        $people = $kind ? $direction($kind)->orderBy('id')->forPage($page, 20)->get()->map(fn ($u) => $this->card($u, $viewer))->all() : [];
        return [...$counts, 'kind' => $kind, 'people' => $people, 'page' => $page, 'more' => $kind && $counts[$kind] > $page * 20];
    }

    public function suggestions(User $target, ?User $viewer): array
    {
        return $this->people($viewer)->where('id', '!=', $target->id)->when($viewer, fn ($q) => $q->where('id', '!=', $viewer->id))
            ->orderByDesc('id')->limit(3)->get()->map(fn ($u) => $this->card($u, $viewer))->all();
    }

    public static function awards(User $user, string $audience): array
    {
        $choices = $user->profile?->editor_details['growth_badge_visibility'] ?? [];
        $levels = $audience === 'owner' ? ['private','community','public'] : ($audience === 'member' ? ['community','public'] : ['public']);
        return DB::table('achievement_awards')->where('user_id', $user->id)->whereNull('revoked_at')
            ->orderByDesc('earned_at')->orderBy('badge_id')->get(['badge_id','snapshot'])->map(function ($row) use ($levels,$choices,$audience) {
                $visibility = $choices[(string) $row->badge_id] ?? 'private';
                $data = json_decode($row->snapshot, true);
                if (! in_array($visibility, $levels, true) || ! is_string($data['name'] ?? null)) return null;
                return $audience === 'owner' ? ['id'=>(string)$row->badge_id, 'name'=>$data['name'], 'visibility'=>$visibility] : ['name'=>$data['name']];
            })->filter()->values()->all();
    }
}
