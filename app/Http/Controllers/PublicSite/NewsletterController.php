<?php

namespace App\Http\Controllers\PublicSite;

use App\Domain\Newsletter\Services\NewsletterPresentation;
use App\Domain\Newsletter\Services\NewsletterReview;
use App\Http\Controllers\Admin\NewsletterController as Studio;
use App\Http\Controllers\Controller;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Inertia\Inertia;
use Inertia\Response;

/** Public reading page for published newsletter issues. */
final class NewsletterController extends Controller
{
    public function index(): Response
    {
        abort_unless(config('newsletter.enabled'), 404);
        $issues = DB::table('newsletter_issues')->where('status', 'published')->whereNotNull('published_at')
            ->orderByDesc('published_at')->orderByDesc('id')->paginate(13);

        return Inertia::render('newsletter/Index', ['issues' => [
            'data' => array_map(static fn (object $issue): array => [
                'slug' => $issue->slug, 'title' => $issue->title, 'summary' => $issue->summary,
                'category' => $issue->category, 'published_at' => $issue->published_at,
                'cover' => Studio::coverUrl($issue, '/newsroom/'.$issue->slug.'/cover'),
                'hero_alt' => $issue->hero_alt, 'tags' => array_slice(json_decode($issue->tags ?? '[]', true) ?: [], 0, 3),
            ], $issues->items()),
            'page' => $issues->currentPage(), 'pages' => $issues->lastPage(),
        ]]);
    }

    public function show(string $slug): Response
    {
        $issue = $this->published($slug);
        $html = NewsletterReview::html($issue->body_markdown);

        return Inertia::render('newsletter/Show', ['issue' => [
            'title' => $issue->title, 'summary' => $issue->summary, 'meta_description' => $issue->meta_description, 'category' => $issue->category, 'published_at' => $issue->published_at,
            'takeaways' => json_decode($issue->takeaways, true) ?: [], 'sources' => json_decode($issue->sources, true) ?: [],
            'references' => \App\Domain\Newsletter\Services\NewsletterReferences::view(json_decode($issue->references ?? '[]', true) ?: []),
            'tags' => json_decode($issue->tags ?? '[]', true) ?: [], 'html' => $html,
            'contents' => NewsletterPresentation::contents($html), 'presentation' => NewsletterPresentation::view($issue->presentation, $issue->body_markdown),
            'cover' => Studio::coverUrl($issue, '/newsroom/'.$issue->slug.'/cover'), 'hero_alt' => $issue->hero_alt,
        ]]);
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
