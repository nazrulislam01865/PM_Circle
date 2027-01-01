<?php

namespace App\Http\Controllers\PublicSite;

use App\Domain\Newsletter\Services\NewsletterPresentation;
use App\Domain\Newsletter\Services\NewsletterPictures;
use App\Domain\Newsletter\Services\NewsletterReview;
use App\Domain\Trends\InsightEngagement;
use App\Domain\Trends\TrendReports;
use App\Http\Controllers\Admin\NewsletterController as Studio;
use App\Http\Controllers\Controller;
use App\Support\Admin\PublicPageContent;
use App\Support\ApplicationPath;
use Illuminate\Database\Query\Builder;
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
        $input = static fn (string $key): string => is_string($v = $request->query($key)) ? mb_substr(trim($v), 0, 120) : '';
        $q = $input('q');
        $type = $input('type');
        $topic = $input('topic');
        $geo = $input('geo');
        $viewer = $request->user()?->id;
        $base = $this->released();
        $effectiveType = "COALESCE(i.editorial_type, CASE i.kind WHEN 'news' THEN 'News' WHEN 'evergreen' THEN 'Evergreen' ELSE i.kind END)";
        $types = (clone $base)->selectRaw("$effectiveType AS label")->distinct()->orderBy('label')->get()->pluck('label');
        $geographies = (clone $base)->whereNotNull('i.geography')->distinct()->orderBy('i.geography')->pluck('i.geography');
        $topics = (clone $base)->distinct()->orderBy('i.category')->pluck('i.category');
        $search = '%'.strtr(mb_strtolower($q), ['!' => '!!', '%' => '!%', '_' => '!_']).'%';
        $issues = $this->cardQuery($viewer)
            ->when($saved, fn ($query) => $query->join('newsletter_bookmarks as b', 'b.article_id', '=', 'i.id')->where('b.user_id', $viewer ?? 0)->orderByDesc('b.created_at'))
            ->when($q !== '', fn ($query) => $query->where(fn ($where) => $where->whereRaw("LOWER(i.title) LIKE ? ESCAPE '!'", [$search])->orWhereRaw("LOWER(i.summary) LIKE ? ESCAPE '!'", [$search])))
            ->when($type !== '', fn ($query) => $query->whereRaw("$effectiveType = ?", [$type]))
            ->when($geo !== '', fn ($query) => $query->where('i.geography', $geo))
            ->when($topic !== '', fn ($query) => $query->where('i.category', $topic))
            ->orderByDesc('i.published_at')->orderByDesc('i.id')->paginate(12);

        return Inertia::render('newsletter/Index', ['pageCopy' => PublicPageContent::load('newsroom'), 'issues' => [
            'data' => array_map($this->card(...), $issues->items()),
            'page' => $issues->currentPage(), 'pages' => $issues->lastPage(), 'total' => $issues->total(),
        ], 'saved' => $saved, 'filters' => compact('q', 'type', 'topic', 'geo'), 'facets' => compact('topics', 'types', 'geographies')]);
    }

    private function released(): Builder
    {
        return DB::table('newsletter_issues as i')->where('i.status', 'published')->whereNotNull('i.published_at')
            ->where('i.published_at', '<=', now());
    }

    private function cardQuery(?int $viewer): Builder
    {
        $query = $this->released()->select([
            'i.id', 'i.slug', 'i.title', 'i.summary', 'i.kind', 'i.editorial_type', 'i.geography', 'i.category', 'i.published_at', 'i.tags',
            'i.cover_status', 'i.cover_path', 'i.hero_style', 'i.hero_alt', 'i.body_markdown',
        ]);
        if ($viewer !== null) {
            $query->selectSub(DB::table('newsletter_bookmarks as mine')->selectRaw('1')
                ->whereColumn('mine.article_id', 'i.id')->where('mine.user_id', $viewer)->limit(1), 'saved');
        }

        return $query;
    }

    private function card(object $issue): array
    {
        return [
            'slug' => $issue->slug, 'title' => $issue->title, 'summary' => $issue->summary,
            'kind' => $issue->editorial_type ?? ucfirst($issue->kind), 'geography' => $issue->geography, 'category' => $issue->category, 'published_at' => $issue->published_at,
            'cover' => Studio::coverUrl($issue, '/newsroom/'.$issue->slug.'/cover', growth: true),
            'hero_alt' => $issue->hero_alt, 'tags' => array_slice(json_decode($issue->tags ?? '[]', true) ?: [], 0, 3),
            'readMinutes' => TrendReports::readingMinutes($issue->body_markdown), 'saved' => (bool) ($issue->saved ?? false),
        ];
    }

    public function show(Request $request, string $slug): Response
    {
        $viewer = $request->user()?->id;
        $issue = InsightEngagement::hydrate(collect([$this->published($slug)]), $viewer, 'newsletter')->first();
        $html = NewsletterReview::html($issue->body_markdown, NewsletterPictures::sources((int) $issue->id,
            static fn (int $picture): string => ApplicationPath::url('/newsroom/'.$issue->slug.'/pictures/'.$picture)));
        \App\Domain\Growth\GrowthArticleReads::record($request, (int) $issue->id);

        return Inertia::render('newsletter/Show', ['pageCopy' => PublicPageContent::load('newsroom'), 'issue' => [
            'kind' => $issue->editorial_type ?? ucfirst($issue->kind), 'geography' => $issue->geography, 'title' => $issue->title, 'summary' => $issue->summary, 'meta_description' => $issue->meta_description, 'category' => $issue->category, 'published_at' => $issue->published_at,
            'takeaways' => json_decode($issue->takeaways, true) ?: [], 'sources' => json_decode($issue->sources, true) ?: [],
            'references' => \App\Domain\Newsletter\Services\NewsletterReferences::view(json_decode($issue->references ?? '[]', true) ?: []),
            'tags' => json_decode($issue->tags ?? '[]', true) ?: [], 'html' => $html,
            'contents' => NewsletterPresentation::contents($html), 'presentation' => NewsletterPresentation::view($issue->presentation, $issue->body_markdown),
            'cover' => Studio::coverUrl($issue, '/newsroom/'.$issue->slug.'/cover', growth: true), 'hero_alt' => $issue->hero_alt,
            'share_cover' => ($issue->cover_status === 'fallback' || ($issue->cover_path && Storage::disk('local')->exists($issue->cover_path)))
                ? Studio::coverUrl($issue, '/newsroom/'.$issue->slug.'/cover', growth: true) : null,
            'slug' => $issue->slug, 'readMinutes' => TrendReports::readingMinutes($issue->body_markdown), 'reviewed' => $issue->reviewed_by !== null,
            'reactionCount' => $issue->reaction_count, 'commentCount' => $issue->comment_count, 'viewerReaction' => $issue->viewer_reaction, 'saved' => $issue->saved,
        ], 'related' => $this->cardQuery($viewer)->where('i.id', '<>', $issue->id)
            ->orderByRaw('CASE WHEN i.category = ? THEN 0 ELSE 1 END', [$issue->category])
            ->orderByDesc('i.published_at')->orderByDesc('i.id')->limit(2)->get()->map($this->card(...))->all(),
            'comments' => InsightEngagement::comments((int) $issue->id, $viewer, store: 'newsletter', sort: 'relevant')]);
    }

    public function cover(string $slug)
    {
        $issue = $this->published($slug);
        // Regeneration retains the last approved image while its replacement is queued.
        abort_unless(in_array($issue->cover_status, ['ready', 'queued', 'running'], true) && $issue->cover_path && Storage::disk('local')->exists($issue->cover_path), 404);

        return Storage::disk('local')->response($issue->cover_path, null, ['Content-Type' => 'image/webp', 'Cache-Control' => 'public, max-age=3600', 'X-Content-Type-Options' => 'nosniff']);
    }

    /** Only a picture the published text shows. Versions that were never released stay private. */
    public function picture(string $slug, int $picture)
    {
        $issue = $this->published($slug);
        abort_unless(in_array($picture, array_column(NewsletterPictures::blocks($issue->body_markdown), 'id'), true), 404);
        $path = NewsletterPictures::file((int) $issue->id, $picture) ?? abort(404);

        return Storage::disk('local')->response($path, null, ['Content-Type' => 'image/webp', 'Cache-Control' => 'public, max-age=3600', 'X-Content-Type-Options' => 'nosniff']);
    }

    private function published(string $slug): object
    {
        abort_unless(config('newsletter.enabled'), 404);

        return $this->released()->where('i.slug', $slug)->first() ?? abort(404);
    }
}
