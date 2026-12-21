<?php

namespace App\Domain\Community\Queries;

use App\Models\MasterDataOption;
use Illuminate\Support\Facades\DB;

/** Design vocabulary. Rows in Master Data override the initial topic choices, including disabled choices. */
final class GrowthConversations
{
    public const FORMATS = ['General Post', 'Question', 'Experience', 'Discussion', 'Achievement', 'Resource'];

    public const LEGACY = ['Questions', 'I learned', 'From my project', 'Ask the community', 'Poll'];

    public const TOPICS = ['Project Management', 'Career Growth', 'AI & Technology', 'Leadership', 'Communication', 'Business Analysis', 'Product Management', 'Agile'];

    public const CATEGORY = 'community_growth_topic';

    public static function topics(): array
    {
        $options = MasterDataOption::query()->where('category', self::CATEGORY)->orderBy('sort_order')->orderBy('id')->get(['label', 'is_active']);

        return $options->isEmpty() ? self::TOPICS : $options->where('is_active', true)->pluck('label')->unique()->values()->all();
    }

    /** Return only aggregate counts for already-authorized comments. */
    public static function reactionCounts(array $ids): array
    {
        if (! $ids) {
            return [];
        }
        $rows = DB::table('comment_likes')->whereIn('comment_id', $ids)->whereIn('type', ['like', 'clap'])
            ->groupBy('comment_id', 'type')->selectRaw('comment_id,type,count(*) as n')->get();
        $counts = [];
        foreach ($rows as $r) {
            $counts[$r->comment_id][$r->type] = (int) $r->n;
        }

        return $counts;
    }

    /** Historical posts keep their stored classification and continue to appear in the matching view. */
    public static function formatsFor(string $type): array
    {
        return match ($type) {
            'Question', 'Questions' => ['Question', 'Questions', 'Ask the community'],
            'Experience' => ['Experience', 'From my project', 'I learned'],
            default => [$type],
        };
    }
}
