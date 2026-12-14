<?php

namespace App\Domain\Trends;

use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;

final class InsightEngagement
{
    public static function hydrate(Collection $rows, ?int $viewer): Collection
    {
        if ($rows->isEmpty()) return $rows;
        $ids = $rows->pluck('id');
        $counts = fn ($table) => DB::table($table)->whereIn('article_id', $ids)->when($table === 'trend_comments',fn ($q)=>$q->whereNull('hidden_at'))->groupBy('article_id')->selectRaw('article_id, count(*) as total')->pluck('total','article_id');
        $reactions = $counts('trend_reactions');
        $comments = $counts('trend_comments');
        $mine = $viewer ? DB::table('trend_reactions')->whereIn('article_id', $ids)->where('user_id', $viewer)->pluck('type','article_id') : collect();
        $saved = $viewer ? DB::table('trend_bookmarks')->whereIn('article_id', $ids)->where('user_id', $viewer)->pluck('article_id')->flip() : collect();
        return $rows->map(function ($row) use ($reactions,$comments,$mine,$saved) {
            $row->reaction_count = (int) $reactions->get($row->id,0);
            $row->comment_count = (int) $comments->get($row->id,0);
            $row->viewer_reaction = $mine->get($row->id);
            $row->saved = $saved->has($row->id);
            return $row;
        });
    }

    public static function comments(int $article, ?int $viewer, int $page = 1, ?int $rootId = null): array
    {
        // Page roots; replies are fetched in one bounded query for those roots.
        $base = DB::table('trend_comments as c')->join('users as u','u.id','=','c.user_id')->leftJoin('profiles as p',function ($join) { $join->on('p.user_id','=','u.id')->where('p.visibility','public'); })->where('c.article_id',$article)->whereNull('c.hidden_at');
        $columns = ['c.id','c.parent_id','c.body','c.mentions','c.created_at','c.user_id','u.name','p.avatar_path','p.role','p.field_visibility'];
        $roots = (clone $base)->whereNull('c.parent_id')->orderByDesc('c.id')->when($rootId !== null, fn ($q) => $q->where('c.id', $rootId), fn ($q) => $q->forPage($page, 10))->get($columns);
        $replies = $roots->isEmpty() ? collect() : (clone $base)->whereIn('c.parent_id',$roots->pluck('id'))->orderBy('c.id')->limit(300)->get($columns);
        $all = $roots->concat($replies);
        $ids = $all->pluck('id');
        $likes = DB::table('trend_comment_likes')->whereIn('comment_id',$ids)->groupBy('comment_id')->selectRaw('comment_id,count(*) as total')->pluck('total','comment_id');
        $mine = $viewer ? DB::table('trend_comment_likes')->whereIn('comment_id',$ids)->where('user_id',$viewer)->pluck('type','comment_id') : collect();
        $serialize = fn ($c) => ['id'=>(int)$c->id,'body'=>$c->body,'created_at'=>$c->created_at,'author'=>['id'=>(int)$c->user_id,'name'=>$c->name,'avatar_path'=>\App\Support\ProfileMediaUrl::for($c->avatar_path,'avatar'),'role'=>((json_decode($c->field_visibility ?? '{}',true)['role'] ?? 'public') === 'public' ? $c->role : null)], 'likes_count'=>(int)$likes->get($c->id,0),'viewer_liked'=>$mine->get($c->id) === 'like', 'viewer_reaction'=>$mine->get($c->id), 'mentions'=>json_decode($c->mentions ?? '[]',true) ?: []];
        $groups = $replies->groupBy('parent_id');
        return ['data'=>$roots->map(fn ($c) => $serialize($c)+['replies'=>$groups->get($c->id,collect())->map($serialize)->values()->all()])->values()->all(),'more'=>$rootId === null && (clone $base)->whereNull('c.parent_id')->count()>$page*10, 'count'=>(clone $base)->count()];
    }
}
