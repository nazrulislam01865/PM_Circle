<?php

namespace App\Http\Controllers\Account;

use App\Domain\Identity\Services\MemberProfileAccess;
use App\Http\Controllers\Controller;
use App\Domain\Community\Services\EngagementStats;
use App\Domain\Community\Queries\PostReactionSummary;
use App\Models\Post;
use Illuminate\Http\Request;
use Inertia\Inertia;
use Inertia\Response;

final class SavedPostsController extends Controller
{
    public function __invoke(Request $request): Response
    {
        $posts = Post::query()->notReportedBy($request->user()->id)->where('status', 'published')->whereIn('visibility', ['public', 'members', Post::ONLY_ME])
                ->whereHas('saves', fn ($query) => $query->where('user_id', $request->user()->id))
                ->whereNotExists(fn ($hidden) => $hidden->selectRaw('1')->from('post_hides')
                    ->whereColumn('post_hides.post_id', 'posts.id')->where('post_hides.user_id', $request->user()->id))
                ->with(['author:id,name,status,is_admin,email_verified_at', 'author.profile:id,user_id,role,avatar_path,visibility,field_visibility'])
                ->when(EngagementStats::readsEnabled(), fn ($query) => PostReactionSummary::selectStats($query
                    ->leftJoin('post_engagement_stats as saved_stats', 'saved_stats.post_id', '=', 'posts.id')
                    ->select('posts.*')
                    ->selectRaw('COALESCE(saved_stats.comments_count, 0) AS comments_count')
                    ->selectRaw('COALESCE(saved_stats.reactions_count, 0) AS reactions_count'), 'saved_stats'))
                ->when(! EngagementStats::readsEnabled(), fn ($query) => $query->withCount(['comments' => fn ($query) => $query->visible(), 'reactions']))
                ->latest('posts.published_at')->paginate(12);
        PostReactionSummary::attach($posts->getCollection(), growth: true);
        $ids = $posts->getCollection()->modelKeys();
        $reactions = $ids ? \Illuminate\Support\Facades\DB::table('post_reactions')->where('user_id', $request->user()->id)->whereIn('post_id', $ids)->pluck('type', 'post_id') : collect();
        $follows = $ids ? \Illuminate\Support\Facades\DB::table('member_follows')->where('follower_id', $request->user()->id)->whereIn('followed_id', $posts->getCollection()->pluck('author_id'))->pluck('followed_id')->flip() : collect();
        $posts->getCollection()->each(function (Post $post) use ($request, $reactions, $follows): void {
            $post->setAttribute('viewer_reaction', $reactions->get($post->id));
            $post->setAttribute('viewer_saved', true);
            if (! $post->is_anonymous) $post->setAttribute('viewer_follows', $follows->has($post->author_id));
            $post->setAttribute('viewer_is_author', $post->author_id === $request->user()->id);
            MemberProfileAccess::decorateAuthor($post->author, $request->user());
            $post->anonymizeForPublic();
        });

        return Inertia::render('community/SavedPosts', ['posts' => $posts, 'growthClapEnabled' => fn () => in_array('clap', \App\Support\Community\ReactionIconCatalog::activeTypes(true), true)]);
    }
}
