<?php

namespace App\Http\Controllers\PublicSite;

use App\Domain\Trends\InsightEngagement;
use App\Domain\Community\Services\CommentMentions;
use App\Domain\Trends\TrendReports;
use App\Http\Controllers\Controller;
use App\Support\Admin\PublicPageContent;
use App\Support\Community\ReactionIconCatalog;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;

class InsightInteractionController extends Controller
{
    /** Table prefix of the article store; the Newsroom subclass uses its own tables. */
    protected const STORE = 'trend';

    protected function article(string $slug, ?string $setting = null): object
    {
        if ($setting) abort_unless(PublicPageContent::load('trends')['detail'][$setting],403);
        $row = TrendReports::published()->where('slug',$slug)->first(['id']);
        abort_unless($row,404);
        return $row;
    }

    public function reaction(Request $request, string $slug)
    {
        $article = $this->article($slug);
        $key = ['article_id'=>$article->id,'user_id'=>$request->user()->id];
        $type = $request->isMethod('DELETE') ? null : $request->validate(['type'=>['required',Rule::in(ReactionIconCatalog::activeTypes())]])['type'];
        if ($type === null) DB::table(static::STORE.'_reactions')->where($key)->delete();
        else DB::table(static::STORE.'_reactions')->upsert([$key+['type'=>$type,'created_at'=>now(),'updated_at'=>now()]],['article_id','user_id'],['type','updated_at']);
        return response()->json(['reaction'=>$type,'count'=>DB::table(static::STORE.'_reactions')->where('article_id',$article->id)->count()]);
    }

    public function bookmark(Request $request, string $slug)
    {
        $article = $this->article($slug,'saveEnabled');
        $key = ['article_id'=>$article->id,'user_id'=>$request->user()->id];
        if ($request->isMethod('DELETE')) DB::table(static::STORE.'_bookmarks')->where($key)->delete();
        else DB::table(static::STORE.'_bookmarks')->insertOrIgnore($key+['created_at'=>now(),'updated_at'=>now()]);
        return response()->json(['saved'=>!$request->isMethod('DELETE')]);
    }

    public function comments(Request $request, string $slug)
    {
        $article = $this->article($slug,'commentsEnabled');
        $data = $request->validate(['page'=>['nullable','integer','min:1','max:10000']]);
        return response()->json(InsightEngagement::comments($article->id,$request->user()?->id,$data['page']??1, store: static::STORE));
    }

    /** Per-store fields. Insights keeps its existing schema and behavior. */
    protected function commentAttributes(Request $request): array
    {
        return [];
    }

    public function comment(Request $request, string $slug)
    {
        $article = $this->article($slug,'commentsEnabled');
        $data = $request->validate(['body'=>['required','string','max:2000'],'parent_id'=>['nullable','integer'],'request_key'=>['required','uuid']] + CommentMentions::rules());
        $parent = $data['parent_id']??null;
        abort_if(trim($data['body'])==='',422);
        $attributes = $this->commentAttributes($request);
        DB::transaction(function () use ($article,$request,$data,$parent,$attributes): void {
            if ($parent !== null) abort_unless(DB::table(static::STORE.'_comments')->where('article_id',$article->id)->where('id',$parent)->whereNull('parent_id')->whereNull('hidden_at')->lockForUpdate()->first(['id']),404);
            $replyAuthor = null;
            if ($parent !== null && ! empty($data['mentions'])) {
                $replyAuthor = DB::table(static::STORE.'_comments')->where('article_id', $article->id)->where('id', $data['reply_to_id'] ?? $parent)->where(fn ($q) => $q->where('id', $parent)->orWhere('parent_id', $parent))->whereNull('hidden_at')->value('user_id');
            }
            $mentions = CommentMentions::resolve($request->user(), trim($data['body']), $data['mentions'] ?? [], $replyAuthor === null ? null : (int) $replyAuthor);
            DB::table(static::STORE.'_comments')->insertOrIgnore([...$attributes,'article_id'=>$article->id,'user_id'=>$request->user()->id,'parent_id'=>$parent,'body'=>trim($data['body']),'mentions'=>$mentions ? json_encode($mentions, JSON_THROW_ON_ERROR) : null,'request_key'=>$data['request_key'],'created_at'=>now(),'updated_at'=>now()]);
        });
        return response()->json(InsightEngagement::comments($article->id, $request->user()->id, rootId: $parent === null ? null : (int) $parent, store: static::STORE));
    }

    public function commentAction(Request $request, string $slug, int $comment, string $action)
    {
        $article = $this->article($slug,'commentsEnabled');
        $row = DB::table(static::STORE.'_comments')->where('article_id',$article->id)->where('id',$comment)->whereNull('hidden_at')->first();
        abort_unless($row,404);
        $key = ['comment_id'=>$comment,'user_id'=>$request->user()->id];
        if ($action === 'report') {
            abort_if($request->isMethod('DELETE') || $row->user_id == $request->user()->id,403);
            $reason = $request->validate(['reason'=>['required','string','max:500']])['reason'];
            DB::table(static::STORE.'_comment_reports')->insertOrIgnore($key+['reason'=>$reason,'created_at'=>now(),'updated_at'=>now()]);
            return response()->json(['reported'=>true]);
        }
        $type = $request->isMethod('DELETE') ? null : ($action === 'like' ? 'like' : $request->validate(['type' => ['required', Rule::in(ReactionIconCatalog::activeTypes())]])['type']);
        if ($type === null) DB::table(static::STORE.'_comment_likes')->where($key)->delete();
        else DB::table(static::STORE.'_comment_likes')->upsert([$key + ['type' => $type]], ['comment_id', 'user_id'], ['type']);
        return response()->json(['count'=>DB::table(static::STORE.'_comment_likes')->where('comment_id',$comment)->count(), 'reaction'=>$type, 'liked'=>$type === 'like']);
    }

    public function subscription(Request $request)
    {
        $key = ['user_id'=>$request->user()->id];
        if ($request->isMethod('DELETE')) DB::table('trend_subscribers')->where($key)->delete();
        else {
            $data = $request->validate(['email'=>['required','email','max:254']]);
            abort_unless(strcasecmp($data['email'],$request->user()->email)===0,422,'Use your verified account email.');
            DB::table('trend_subscribers')->insertOrIgnore($key+['created_at'=>now(),'updated_at'=>now()]);
        }
        return response()->json(['subscribed'=>!$request->isMethod('DELETE')]);
    }
}
