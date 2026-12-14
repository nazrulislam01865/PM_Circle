<?php

namespace App\Http\Controllers\PublicSite;

use App\Domain\Trends\TrendReports;
use App\Domain\Trends\InsightEngagement;
use Illuminate\Support\Facades\DB;
use App\Http\Controllers\Controller;
use App\Support\Admin\PublicPageContent;
use Illuminate\Http\Request;
use Inertia\Inertia;
use Inertia\Response;

final class ContentPagesController extends Controller
{
    public function about(): Response
    {
        return Inertia::render('public/About', ['content' => PublicPageContent::load('about')]);
    }

    public function exploreAi(): Response
    {
        return Inertia::render('public/ExploreAi', ['content' => PublicPageContent::load('explore-ai')]);
    }

    public function resumeAssistant(): Response
    {
        return Inertia::render('public/AiResumeAssistant', ['content' => PublicPageContent::load('ai-resume-assistant')]);
    }

    public function refundPolicy(): Response
    {
        return Inertia::render('public/PolicyNotice', ['content' => PublicPageContent::load('refund-policy')]);
    }

    public function trends(Request $request): Response
    {
        $filters = $request->validate(['search' => ['nullable', 'string', 'max:120'], 'topic' => ['nullable', 'string', 'max:80'], 'saved'=>['nullable','boolean']]);
        $search = trim($filters['search'] ?? '');
        $topic = $filters['topic'] ?? 'all';
        $topics = TrendReports::listing()->distinct()->orderBy('category')->pluck('category');
        if ($topic !== 'all' && ! $topics->containsStrict($topic)) $topic = 'all';
        $query = TrendReports::listing();
        $saved = (bool) ($filters['saved'] ?? false);
        if ($saved) {
            if ($request->user()) $query->whereIn('id',DB::table('trend_bookmarks')->where('user_id',$request->user()->id)->select('article_id'));
            else $query->whereRaw('1 = 0');
        }
        if ($topic !== 'all') $query->where('category', $topic);
        if ($search !== '') {
            // Bound query parameters; escape LIKE wildcards for literal user search.
            $pattern = '%'.str_replace(['!', '%', '_'], ['!!', '!%', '!_'], mb_strtolower($search)).'%';
            $query->where(fn ($q) => $q->whereRaw("lower(title) LIKE ? ESCAPE '!'", [$pattern])->orWhereRaw("lower(summary) LIKE ? ESCAPE '!'", [$pattern])->orWhereRaw("lower(category) LIKE ? ESCAPE '!'", [$pattern]));
        }
        $reports = $query->orderByDesc('published_at')->orderByDesc('id')->paginate(12, TrendReports::columns())->withQueryString();
        $reports->setCollection(InsightEngagement::hydrate($reports->getCollection(), $request->user()?->id));
        $sources = TrendReports::sources($reports->getCollection());
        $reports->through(fn ($row) => TrendReports::serialize($row, $sources));
        $content = PublicPageContent::load('trends');
        $content['banner']['title'] = 'Insights';
        return Inertia::render('trends/Index', ['content' => $content['banner'], 'listing' => $content['listing'], 'settings' => $content['detail'], 'reports' => $reports, 'topics' => $topics, 'filters' => ['search' => $search, 'topic' => $topic, 'saved'=>$saved]]);
    }

    public function trendCover(string $slug, string $filename): \Symfony\Component\HttpFoundation\StreamedResponse
    {
        $row = TrendReports::published()->where('slug', $slug)->first(['presentation']);
        abort_unless($row, 404);
        $meta = TrendReports::presentation($row);
        foreach (['hero', 'thumbnail'] as $key) {
            $path = \App\Domain\Trends\TrendCover::storedPath($meta[$key] ?? null);
            if ($path && basename($path) === $filename) {
                $disk = \Illuminate\Support\Facades\Storage::disk('public');
                // Like Daily Challenge, a missing public copy does not require a paid regeneration.
                if (! $disk->exists($path)) {
                    $disk = \Illuminate\Support\Facades\Storage::disk('local');
                    if (! $disk->exists($path)) continue;
                }
                return $disk->response($path, $filename, ['Content-Type' => 'image/webp', 'Cache-Control' => 'public, max-age=3600', 'X-Content-Type-Options' => 'nosniff']);
            }
        }
        abort(404);
    }

    public function show(Request $request, string $slug): Response
    {
        $row = TrendReports::published()->where('slug', $slug)->first();
        abort_unless($row, 404);
        $viewer = $request->user()?->id;
        $row = InsightEngagement::hydrate(collect([$row]), $viewer)->first();
        $content = PublicPageContent::load('trends');
        $base = TrendReports::listing()->where('id', '!=', $row->id);
        $map = fn ($r) => ['slug'=>$r->slug, 'title'=>$r->title, 'date'=>\Illuminate\Support\Carbon::parse($r->published_at)->timezone('Asia/Dhaka')->format('j M Y'), 'readMinutes'=>TrendReports::presentation($r)['readMinutes']??TrendReports::readingMinutes($r->body_markdown)];
        $related = $content['detail']['relatedEnabled'] ? (clone $base)->orderByDesc('published_at')->orderByDesc('id')->limit(3)->get(['slug','title','published_at','presentation','body_markdown'])->map($map) : [];
        $recommended = $content['detail']['relatedEnabled'] ? (clone $base)->where('category',$row->category)->orderByDesc('published_at')->limit(2)->get(['slug','title','published_at','presentation','body_markdown'])->map($map) : [];
        $trending = $content['detail']['relatedEnabled'] ? TrendReports::listing()->where('published_at','>=',now()->subDays(30))->select('category')->selectRaw('count(*) as total')->groupBy('category')->orderByDesc('total')->orderBy('category')->limit(4)->pluck('category') : [];
        return Inertia::render('trends/Show', ['article' => TrendReports::serialize($row, TrendReports::sources(collect([$row])), true), 'related' => $related, 'recommended'=>$recommended, 'trending'=>$trending, 'comments'=>$content['detail']['commentsEnabled'] ? InsightEngagement::comments($row->id,$viewer) : ['data'=>[],'more'=>false], 'subscribed'=>$viewer ? DB::table('trend_subscribers')->where('user_id',$viewer)->exists() : false, 'settings' => $content['detail'], 'pageTitle' => 'Insights']);
    }
}
