<?php

namespace App\Http\Controllers\PublicSite;

use App\Domain\Billing\Queries\CurrentMemberPlan;
use App\Domain\Billing\Queries\ModuleAccess;
use App\Domain\Careers\Services\CareerTrendSettings;
use App\Domain\Trends\TrendReports;
use App\Domain\Trends\InsightEngagement;
use Illuminate\Support\Facades\DB;
use App\Http\Controllers\Controller;
use App\Models\LearningCourse;
use App\Support\Admin\PageVisibility;
use App\Support\Admin\PublicPageContent;
use App\Support\Home\GrowthPublicContent;
use Illuminate\Http\Request;
use Inertia\Inertia;
use Inertia\Response;

final class ContentPagesController extends Controller
{
    public function about(): Response
    {
        return Inertia::render('public/About', ['content' => PublicPageContent::load('about')]);
    }

    public function exploreAi(Request $request): Response
    {
        $content = PublicPageContent::load('explore-ai');

        return Inertia::render('public/ExploreAi', [
            'content' => $content,
            'newsroomEnabled' => (bool) config('newsletter.enabled'),
            'publishedItems' => fn () => $content['features']['enabled'] ? $this->aiDiscoveryItems($request, $content['features']['featureCards']) : [],
        ]);
    }

    private function aiDiscoveryItems(Request $request, array $featureCards): array
    {
        $rules = PageVisibility::rules();
        $visible = static fn (string $path): bool => PageVisibility::blocked($rules, $path) === null;
        $catalog = collect($featureCards)->pluck('id')->all();
        $user = $request->user();
        $plan = $user && app(ModuleAccess::class)->published() !== null ? app(CurrentMemberPlan::class)->code($user) : null;
        $canBrowse = static fn (string $feature): bool => $plan === null || ModuleAccess::value($plan, $feature, false) === true;
        $sources = [];
        if (in_array('challenge', $catalog, true) && $visible('/daily-challenge') && $canBrowse('daily')) {
            $sources['challenge'] = [
                GrowthPublicContent::challenges()->where('status', 'published')
                    ->where(fn ($q) => $q->whereNull('expires_at')->orWhere('expires_at', '>', now()))
                    ->latest('published_at')->latest('id'), '/scenarios/',
            ];
        }
        if (in_array('courses', $catalog, true) && $visible('/learning') && $canBrowse('course_browse')) {
            $sources['learning'] = [
                LearningCourse::query()->where('is_published', true)->where('slug', 'not like', 'workspace-demo-%')
                    ->orderBy('sort_order')->orderBy('id'), '/learning/courses/',
            ];
        }
        if (in_array('trends', $catalog, true) && config('newsletter.enabled') && $visible('/newsroom') && $canBrowse('trends')) {
            $sources['news'] = [GrowthPublicContent::newsroom()->latest('published_at')->latest('id'), '/newsroom/'];
        }
        $items = [];
        foreach ($sources as $key => [$query, $prefix]) {
            try {
                $row = $query->limit(8)->get(['slug', 'title', 'summary'])->first(fn ($item) => $visible($prefix.rawurlencode($item->slug)));
                if ($row) {
                    $items[$key] = ['title' => $row->title, 'summary' => \Illuminate\Support\Str::limit(strip_tags((string) $row->summary), 360), 'href' => $prefix.rawurlencode($row->slug)];
                }
            } catch (\Illuminate\Database\QueryException $error) {
                // Optional public discovery metadata must not break the page.
                report($error);
            }
        }

        return $items;
    }

    public function resumeAssistant(): Response
    {
        return Inertia::render('public/AiResumeAssistant', ['content' => PublicPageContent::load('ai-resume-assistant')]);
    }

    public function refundPolicy(): Response
    {
        return Inertia::render('public/PolicyNotice', ['content' => PublicPageContent::load('refund-policy'), 'policyFrame' => \App\Support\Legal\PublicPolicyFrame::for()]);
    }

    public function trends(Request $request): Response
    {
        $filters = $request->validate(['search' => ['nullable', 'string', 'max:120'], 'topic' => ['nullable', 'string', 'max:80'], 'saved'=>['nullable','boolean'], 'sort'=>['nullable', 'in:newest,oldest']]);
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
        $sort = $filters['sort'] ?? 'newest';
        $query = $sort === 'oldest' ? $query->orderBy('published_at')->orderBy('id') : $query->orderByDesc('published_at')->orderByDesc('id');
        $reports = $query->paginate(12, TrendReports::columns())->withQueryString();
        $reports->setCollection(InsightEngagement::hydrate($reports->getCollection(), $request->user()?->id));
        $sources = TrendReports::sources($reports->getCollection());
        $reports->through(fn ($row) => TrendReports::serialize($row, $sources));
        $content = PublicPageContent::load('trends');
        return Inertia::render('trends/Index', ['content' => $content['banner'], 'listing' => $content['listing'], 'feedCopy' => $content['feed'], 'settings' => $content['detail'], 'reports' => $reports, 'topics' => $topics, 'filters' => ['search' => $search, 'topic' => $topic, 'saved'=>$saved, 'sort'=>$sort]]);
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
        $trendConfig = app(CareerTrendSettings::class)->get();
        $readerSettings = CareerTrendSettings::readerPresentation($trendConfig);
        $base = TrendReports::listing()->where('id', '!=', $row->id);
        $map = fn ($r) => ['slug'=>$r->slug, 'title'=>$r->title, 'date'=>\Illuminate\Support\Carbon::parse($r->published_at)->toIso8601String(), 'readMinutes'=>TrendReports::presentation($r)['readMinutes']??TrendReports::readingMinutes($r->body_markdown, $readerSettings['readingSpeed'])];
        $related = $content['detail']['relatedEnabled'] ? (clone $base)->orderByDesc('published_at')->orderByDesc('id')->limit(3)->get(['slug','title','published_at','presentation','body_markdown'])->map($map) : [];
        $recommended = $content['detail']['relatedEnabled'] ? (clone $base)->where('category',$row->category)->orderByDesc('published_at')->limit(2)->get(['slug','title','published_at','presentation','body_markdown'])->map($map) : [];
        $trending = $content['detail']['relatedEnabled'] ? TrendReports::listing()->where('published_at','>=',now()->subDays(30))->select('category')->selectRaw('count(*) as total')->groupBy('category')->orderByDesc('total')->orderBy('category')->limit(4)->pluck('category') : [];
        $article = TrendReports::serialize($row, TrendReports::sources(collect([$row])), true, $readerSettings['readingSpeed']);
        // Prefer the presentation snapshot captured at generation; older articles fall back to live config.
        $snapshot = $article['readerPresentation'] ?? null;
        if (is_array($snapshot)) {
            if (is_string($snapshot['typography'] ?? null)) $readerSettings['typography'] = $snapshot['typography'];
            if (is_numeric($snapshot['fontSize'] ?? null)) $readerSettings['fontSize'] = max(14, min(24, (int) $snapshot['fontSize']));
        }
        return Inertia::render('trends/Show', ['article' => $article, 'related' => $related, 'recommended'=>$recommended, 'trending'=>$trending, 'comments'=>$content['detail']['commentsEnabled'] ? InsightEngagement::comments($row->id,$viewer) : ['data'=>[],'more'=>false], 'subscribed'=>$viewer ? DB::table('trend_subscribers')->where('user_id',$viewer)->exists() : false, 'settings' => $content['detail'], 'readerSettings' => $readerSettings, 'pageTitle' => $content['reader']['breadcrumbLabel'], 'readerCopy' => $content['reader']]);
    }
}
