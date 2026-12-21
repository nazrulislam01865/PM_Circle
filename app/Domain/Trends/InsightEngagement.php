<?php

namespace App\Domain\Trends;

use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;

/** `$store` is the fixed table prefix: `trend` for Insights, `newsletter` for the Newsroom. Never pass user input. */
final class InsightEngagement
{
    public static function hydrate(Collection $rows, ?int $viewer, string $store = 'trend'): Collection
    {
        if ($rows->isEmpty()) return $rows;
        $ids = $rows->pluck('id');
        $counts = fn ($table) => DB::table($table)->whereIn('article_id', $ids)->when($table === $store.'_comments',fn ($q)=>$q->whereNull('hidden_at'))->groupBy('article_id')->selectRaw('article_id, count(*) as total')->pluck('total','article_id');
        $reactions = $counts($store.'_reactions');
        $comments = $counts($store.'_comments');
        $mine = $viewer ? DB::table($store.'_reactions')->whereIn('article_id', $ids)->where('user_id', $viewer)->pluck('type','article_id') : collect();
        $saved = $viewer ? DB::table($store.'_bookmarks')->whereIn('article_id', $ids)->where('user_id', $viewer)->pluck('article_id')->flip() : collect();
        return $rows->map(function ($row) use ($reactions,$comments,$mine,$saved) {
            $row->reaction_count = (int) $reactions->get($row->id,0);
            $row->comment_count = (int) $comments->get($row->id,0);
            $row->viewer_reaction = $mine->get($row->id);
            $row->saved = $saved->has($row->id);
            return $row;
        });
    }

    public static function comments(int $article, ?int $viewer, int $page = 1, ?int $rootId = null, string $store = 'trend', string $sort = 'newest'): array
    {
        // Page roots; replies are fetched in one bounded query for those roots.
        $base = DB::table($store.'_comments as c')->join('users as u','u.id','=','c.user_id')->leftJoin('profiles as p',function ($join) { $join->on('p.user_id','=','u.id')->where('p.visibility','public'); })->where('c.article_id',$article)->whereNull('c.hidden_at');
        $columns = ['c.id','c.parent_id','c.body','c.mentions','c.created_at','c.user_id','u.name','p.avatar_path','p.role','p.field_visibility'];
        if ($store === 'newsletter') $columns = [...$columns, 'c.anonymous', 'p.user_id as public_profile_id'];
        $roots = (clone $base)->whereNull('c.parent_id')
            ->when($sort === 'relevant', fn ($q) => $q->orderByDesc(DB::table($store.'_comment_likes as sortlikes')->selectRaw('count(*)')->whereColumn('sortlikes.comment_id','c.id')))
            ->orderBy('c.id', $sort === 'oldest' ? 'asc' : 'desc')->when($rootId !== null, fn ($q) => $q->where('c.id', $rootId), fn ($q) => $q->forPage($page, 10))->get($columns);
        $replies = $roots->isEmpty() ? collect() : (clone $base)->whereIn('c.parent_id',$roots->pluck('id'))->orderBy('c.id')->limit(300)->get($columns);
        $all = $roots->concat($replies);
        $ids = $all->pluck('id');
        $likes = DB::table($store.'_comment_likes')->whereIn('comment_id',$ids)->groupBy('comment_id')->selectRaw('comment_id,count(*) as total')->pluck('total','comment_id');
        $mine = $viewer ? DB::table($store.'_comment_likes')->whereIn('comment_id',$ids)->where('user_id',$viewer)->pluck('type','comment_id') : collect();
        $serialize = function($c) use ($store, $viewer, $mine, $likes) {
            $anonymous = (bool) ($c->anonymous ?? false);
            $identity = $anonymous ? ['id'=>0, 'name'=>'Anonymous member', 'avatar_path'=>null, 'role'=>null] : ['id'=>(int)$c->user_id,'name'=>$c->name,'avatar_path'=>\App\Support\ProfileMediaUrl::for($c->avatar_path,'avatar'),'role'=>((json_decode($c->field_visibility ?? '{}',true)['role'] ?? 'public') === 'public' ? $c->role : null)];
            return [...($store === 'newsletter' ? ['anonymous'=>$anonymous, 'can_view_profile'=>!$anonymous && $c->public_profile_id !== null, 'mine'=>$viewer !== null && $viewer === (int)$c->user_id] : []), 'id'=>(int)$c->id,'body'=>$c->body,'created_at'=>\Illuminate\Support\Carbon::parse($c->created_at)->toIso8601String(),'author'=>$identity, 'likes_count'=>(int)$likes->get($c->id,0),'viewer_liked'=>$mine->get($c->id) === 'like', 'viewer_reaction'=>$mine->get($c->id), 'mentions'=>$anonymous ? [] : (json_decode($c->mentions ?? '[]',true) ?: [])];
        };
        $groups = $replies->groupBy('parent_id');
        return ['data'=>$roots->map(fn ($c) => $serialize($c)+['replies'=>$groups->get($c->id,collect())->map($serialize)->values()->all()])->values()->all(),'more'=>$rootId === null && (clone $base)->whereNull('c.parent_id')->count()>$page*10, 'count'=>(clone $base)->count()];
    }

    /** Settles a pending report once. Approving it hides the comment and its replies. */
    public static function reviewReport(int $report, string $decision, int $actor, string $store = 'trend'): void
    {
        DB::transaction(function () use ($report, $decision, $actor, $store): void {
            $row = DB::table($store.'_comment_reports')->where('id', $report)->lockForUpdate()->first();
            abort_unless($row, 404);
            if ($row->status !== 'pending') return;
            if ($decision === 'approved') DB::table($store.'_comments')->where(fn ($q) => $q->where('id', $row->comment_id)->orWhere('parent_id', $row->comment_id))->update(['hidden_at' => now()]);
            DB::table($store.'_comment_reports')->where('id', $report)->update(['status' => $decision, 'reviewed_by' => $actor, 'reviewed_at' => now(), 'updated_at' => now()]);
        });
    }
}
