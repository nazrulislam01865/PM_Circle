<?php

namespace App\Domain\Community\Queries;

use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/** Reactions on event comments, lesson comments, course reviews and their replies. */
final class ContentReactions
{
    /** False until the member's database has the table, so pages keep working before migrating. */
    public static function available(): bool
    {
        return Schema::hasTable('content_reactions');
    }

    /**
     * @param list<int> $ids
     * @return array<int,array{total:int,viewer:?string}>|null
     */
    public static function summaries(string $target, array $ids, ?int $viewerId): ?array
    {
        if (! self::available()) {
            return null;
        }
        $result = array_fill_keys($ids, ['total' => 0, 'viewer' => null]);
        foreach (DB::table('content_reactions')->where('target', $target)->whereIn('target_id', $ids)->get(['target_id', 'user_id', 'type']) as $row) {
            $result[$row->target_id]['total']++;
            if ($viewerId !== null && (int) $row->user_id === $viewerId) {
                $result[$row->target_id]['viewer'] = $row->type;
            }
        }

        return $result;
    }
}
