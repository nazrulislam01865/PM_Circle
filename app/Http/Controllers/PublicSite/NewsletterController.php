<?php

namespace App\Http\Controllers\PublicSite;

use App\Domain\Newsletter\Services\NewsletterPresentation;
use App\Domain\Newsletter\Services\NewsletterReview;
use App\Domain\Trends\InsightEngagement;
use App\Domain\Trends\TrendReports;
use App\Http\Controllers\Admin\NewsletterController as Studio;
use App\Http\Controllers\Controller;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Inertia\Inertia;
use Inertia\Response;

/** Public reading page for published newsletter issues. */
final class NewsletterController extends Controller
{
    public function index(Request $request): Response
    {
        abort_unless(config('newsletter.enabled'), 404);
        $saved = $request->boolean('saved');
        // A guest has no saved articles, so the join on a null user returns none.
        $issues = DB::table('newsletter_issues as i')->where('i.status', 'published')->whereNotNull('i.published_at')
            ->when($saved, fn ($query) => $query->join('newsletter_bookmarks as b', 'b.article_id', '=', 'i.id')->where('b.user_id', $request->user()->id ?? 0)->orderByDesc('b.created_at'))
            ->orderByDesc('i.published_at')->orderByDesc('i.id')->paginate($saved ? 12 : 13, ['i.*']);

        return Inertia::render('newsletter/Index', ['issues' => [
            'data' => array_map(static fn (object $issue): array => [
                'slug' => $issue->slug, 'title' => $issue->title, 'summary' => $issue->summary,
                'category' => $issue->category, 'published_at' => $issue->published_at,
                'cover' => Studio::coverUrl($issue, '/newsroom/'.$issue->slug.'/cover'),
                'hero_alt' => $issue->hero_alt, 'tags' => array_slice(json_decode($issue->tags ?? '[]', true) ?: [], 0, 3),
            ], $issues->items()),
            'page' => $issues->currentPage(), 'pages' => $issues->lastPage(),
        ], 'saved' => $saved]);
    }

    public function show(Request $request, string $slug): Response
    {
        $viewer = $request->user()?->id;
        $issue = InsightEngagement::hydrate(collect([$this->published($slug)]), $viewer, 'newsletter')->first();
        $html = NewsletterReview::html($issue->body_markdown);

        return Inertia::render('newsletter/Show', ['issue' => [
            'title' => $issue->title, 'summary' => $issue->summary, 'meta_description' => $issue->meta_description, 'category' => $issue->category, 'published_at' => $issue->published_at,
            'takeaways' => json_decode($issue->takeaways, true) ?: [], 'sources' => json_decode($issue->sources, true) ?: [],
            'references' => \App\Domain\Newsletter\Services\NewsletterReferences::view(json_decode($issue->references ?? '[]', true) ?: []),
            'tags' => json_decode($issue->tags ?? '[]', true) ?: [], 'html' => $html,
            'contents' => NewsletterPresentation::contents($html), 'presentation' => NewsletterPresentation::view($issue->presentation, $issue->body_markdown),
            'cover' => Studio::coverUrl($issue, '/newsroom/'.$issue->slug.'/cover'), 'hero_alt' => $issue->hero_alt,
            'slug' => $issue->slug, 'readMinutes' => TrendReports::readingMinutes($issue->body_markdown), 'reviewed' => $issue->reviewed_by !== null,
            'reactionCount' => $issue->reaction_count, 'commentCount' => $issue->comment_count, 'viewerReaction' => $issue->viewer_reaction, 'saved' => $issue->saved,
        ], 'comments' => InsightEngagement::comments((int) $issue->id, $viewer, store: 'newsletter')]);
    }

    public function cover(string $slug)
    {
        $issue = $this->published($slug);
        abort_unless($issue->cover_status === 'ready' && Storage::disk('local')->exists($issue->cover_path), 404);

        return Storage::disk('local')->response($issue->cover_path, null, ['Content-Type' => 'image/webp', 'Cache-Control' => 'public, max-age=3600', 'X-Content-Type-Options' => 'nosniff']);
    }

    private function published(string $slug): object
    {
        abort_unless(config('newsletter.enabled'), 404);

        return DB::table('newsletter_issues')->where('slug', $slug)->where('status', 'published')->first() ?? abort(404);
    }
}
