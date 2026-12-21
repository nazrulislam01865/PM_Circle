<?php

namespace App\Http\Controllers\PublicSite;

use Illuminate\Support\Facades\DB;
use Illuminate\Http\Request;
use App\Domain\Trends\InsightEngagement;

/** Insights reactions, saves and comments for published Newsroom articles, kept in the newsletter_* tables. */
final class NewsroomInteractionController extends InsightInteractionController
{
    protected const STORE = 'newsletter';

    public function comments(Request $request, string $slug)
    {
        $article = $this->article($slug);
        $data = $request->validate(['page' => ['nullable','integer','min:1','max:10000'], 'sort' => ['nullable','in:relevant,newest,oldest']]);
        return response()->json(InsightEngagement::comments($article->id, $request->user()?->id, $data['page'] ?? 1,
            store: static::STORE, sort: $data['sort'] ?? 'relevant'));
    }

    protected function commentAttributes(Request $request): array
    {
        $request->validate(['anonymous' => ['sometimes', 'boolean']]);
        return ['anonymous' => $request->boolean('anonymous')];
    }

    public function manageComment(Request $request, string $slug, int $comment)
    {
        $article = $this->article($slug);
        $delete = $request->isMethod('DELETE');
        $body = $delete ? '' : trim($request->validate(['body' => ['required', 'string', 'max:2000']])['body']);
        abort_if(!$delete && $body === '', 422);
        DB::transaction(function () use ($request, $article, $comment, $delete, $body) {
            $row = DB::table('newsletter_comments')->where('article_id', $article->id)->where('id', $comment)->whereNull('hidden_at')->lockForUpdate()->first(['id','user_id','parent_id']);
            abort_unless($row, 404);
            abort_unless((int) $row->user_id === (int) $request->user()->id, 403);
            if ($delete) {
                // Retain moderation history and hide dependent replies atomically.
                DB::table('newsletter_comments')->where('article_id', $article->id)->where(fn ($q) => $q->where('id', $comment)->orWhere('parent_id', $comment))->whereNull('hidden_at')->update(['hidden_at' => now(), 'updated_at' => now()]);
            } else {
                DB::table('newsletter_comments')->where('id', $comment)->update(['body' => $body, 'mentions' => null, 'updated_at' => now()]);
            }
        });
        return response()->json(InsightEngagement::comments((int) $article->id, (int) $request->user()->id, store: static::STORE, sort: 'relevant'));
    }

    /** The Insights page switches do not apply to the Newsroom, so `$setting` is not used. */
    protected function article(string $slug, ?string $setting = null): object
    {
        abort_unless(config('newsletter.enabled'), 404);

        return DB::table('newsletter_issues')->where('slug', $slug)->where('status', 'published')->whereNotNull('published_at')->where('published_at', '<=', now())->first(['id']) ?? abort(404);
    }
}
