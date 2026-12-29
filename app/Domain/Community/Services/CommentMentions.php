<?php

namespace App\Domain\Community\Services;

use App\Domain\Identity\Services\ProfileFieldPrivacy;
use App\Models\User;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

final class CommentMentions
{
    public static function rules(): array
    {
        return [
            'mentions' => ['sometimes', 'array', 'max:10'],
            'mentions.*' => ['required', 'array:id,start'],
            'mentions.*.id' => ['required', 'integer', 'min:1'],
            'mentions.*.start' => ['required', 'integer', 'min:0', 'max:20000', 'distinct'],
            'reply_to_id' => ['nullable', 'integer', 'min:1'],
        ];
    }

    public static function followedMembers(User $viewer): Builder
    {
        return User::query()->where('is_admin', false)->where('status', 'active')
            ->whereIn('id', DB::table('member_follows')->where('follower_id', $viewer->id)->select('followed_id'))
            ->when(config('pmwaypoint.email_verification_required'), fn ($query) => $query->whereNotNull('email_verified_at'))
            ->whereHas('profile', function ($profile) use ($viewer): void {
                $profile->whereIn('visibility', ProfileFieldPrivacy::profileAudiences($viewer));
                ProfileFieldPrivacy::restrictPublicDirectoryField($profile, 'full_name', $viewer);
            });
    }

    /** Offsets use UTF-16 code units, matching the browser textarea. Never trust a client-supplied label. */
    public static function resolve(User $actor, string $body, array $requested, ?int $replyAuthor = null): array
    {
        if ($requested === []) return [];
        $ids = array_unique(array_column($requested, 'id'));
        $members = self::followedMembers($actor)->whereIn('id', $ids)->pluck('name', 'id');
        if ($replyAuthor && in_array($replyAuthor, array_map('intval', $ids), true) && ! $members->has($replyAuthor)) {
            // Staff are not offered as suggestions, but replying to their comment addresses them by name.
            $name = User::query()->whereKey($replyAuthor)->where('status', 'active')->value('name');
            if ($name !== null) $members->put($replyAuthor, $name);
        }
        usort($requested, fn ($a, $b) => (int) $a['start'] <=> (int) $b['start']);
        $encoded = mb_convert_encoding($body, 'UTF-16LE', 'UTF-8');
        $end = 0;
        $resolved = [];
        foreach ($requested as $item) {
            $id = (int) $item['id'];
            $start = (int) $item['start'];
            $name = $members->get($id);
            $label = $name === null ? '' : '@'.trim($name);
            $bytes = mb_convert_encoding($label, 'UTF-16LE', 'UTF-8');
            $offset = $start * 2;
            $before = mb_convert_encoding(substr($encoded, 0, $offset), 'UTF-8', 'UTF-16LE');
            $after = mb_convert_encoding(substr($encoded, $offset + strlen($bytes)), 'UTF-8', 'UTF-16LE');
            if ($label === '' || $start < $end || substr($encoded, $offset, strlen($bytes)) !== $bytes
                || ($start > 0 && ! preg_match('/\s$/u', $before)) || preg_match('/^[\p{L}\p{N}_@]/u', $after)) {
                throw ValidationException::withMessages(['mentions' => 'A mention is no longer available. Remove it and select the member again.']);
            }
            $resolved[] = ['id' => $id, 'start' => $start, 'label' => $label];
            $end = $start + intdiv(strlen($bytes), 2);
        }
        return $resolved;
    }
}
