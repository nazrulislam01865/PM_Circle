<?php

namespace App\Http\Controllers\Admin;

use App\Domain\AI\Services\GenerationUsage;
use App\Domain\AI\Services\AiAdminAccess;
use App\Domain\AI\Support\AiFailure;
use App\Domain\Newsletter\Jobs\GenerateNewsletterCover;
use App\Domain\Newsletter\Services\NewsletterAi;
use App\Domain\Newsletter\Services\NewsletterDedupe;
use App\Domain\Newsletter\Services\NewsletterEstimate;
use App\Domain\Newsletter\Services\NewsletterMessages;
use App\Domain\Newsletter\Services\NewsletterPipeline;
use App\Domain\Newsletter\Services\NewsletterPresentation;
use App\Domain\Newsletter\Services\NewsletterReadiness;
use App\Domain\Newsletter\Services\NewsletterReview;
use App\Domain\Newsletter\Services\NewsletterSchedule;
use App\Domain\Newsletter\Services\NewsletterSettings;
use App\Domain\Newsletter\Services\NewsletterSimulation;
use App\Domain\Newsletter\Services\NewsletterSources;
use App\Domain\Trends\InsightEngagement;
use App\Http\Controllers\Controller;
use App\Http\Requests\Admin\SaveNewsletterSettingsRequest;
use App\Support\Admin\StaffAccess;
use Carbon\CarbonImmutable;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;
use Inertia\Inertia;
use Inertia\Response;

/** AI Insights Studio: the newsletter pipeline workspace. Separate from the Insights newsroom. */
final class NewsletterController extends Controller
{
    public function __construct(private readonly NewsletterSettings $settings, private readonly NewsletterEstimate $estimate) {}

    public function setup(): Response
    {
        return Inertia::render('admin/NewsletterSetup', [...$this->studio(), 'readiness' => fn () => $this->readiness(), 'wordRanges' => NewsletterSettings::WORD_RANGES,
            'timezones' => array_map(static function (string $zone): array {
                $offset = now($zone)->format('P');

                return ['value' => $zone, 'label' => $zone.' (UTC'.($offset === '+00:00' ? '' : preg_replace(['/^([+-])0/', '/:00$/'], ['$1', ''], $offset)).')'];
            }, \DateTimeZone::listIdentifiers())]);
    }

    public function update(SaveNewsletterSettingsRequest $request): JsonResponse
    {
        // Settings of a running schedule decide what is published, so they need the publish permission too.
        if ($this->settings->record()->automation_active) {
            abort_unless(StaffAccess::allows($request->user(), 'newsletter.publish'), 403, 'Pause automation or ask someone with publish access.');
        }
        $version = $this->settings->save($request->settings(), (int) $request->validated('version'), $request->user()->id);
        if ($version === null) {
            return response()->json(['message' => 'Another administrator saved newer settings. Reload to continue.'], 409);
        }

        return response()->json(['version' => $version, ...$this->automation()]);
    }

    public function automate(Request $request, NewsletterAi $ai): JsonResponse
    {
        $active = $request->validate(['active' => ['required', 'boolean']])['active'];
        if ($active) {
            $settings = $this->settings->get();
            $problem = match (true) {
                $settings['mode'] !== 'auto' => 'Choose Auto Mode before starting automation.',
                NewsletterSettings::problems($settings) !== [] => implode(' ', NewsletterSettings::problems($settings)),
                NewsletterSchedule::next($settings) === null => 'Choose at least one upcoming publish day.',
                ($code = $ai->problem()) !== null => NewsletterMessages::describe($code),
                default => null,
            };
            if ($problem) {
                throw ValidationException::withMessages(['active' => $problem]);
            }
        }
        $this->settings->setAutomation((bool) $active, $request->user()->id, $active ? null : 'ADMIN');

        return response()->json($this->automation());
    }

    public function simulate(Request $request, NewsletterSimulation $simulation): JsonResponse
    {
        return response()->json($simulation->run($request->validate(['scenario' => ['required', 'in:'.implode(',', NewsletterSimulation::SCENARIOS)]])['scenario'], $request->user()->id));
    }

    public function draft(Request $request, NewsletterPipeline $pipeline, NewsletterAi $ai): JsonResponse
    {
        // An explicit null topic lets the pipeline choose the story from the saved setup.
        $data = $request->validate(['topic' => ['present', 'nullable', 'string', 'min:8', 'max:200'], 'angle' => ['nullable', 'string', 'max:500'], 'key' => ['required', 'uuid']]);
        if ($excluded = NewsletterDedupe::excluded($data['topic'].' '.($data['angle'] ?? ''), $this->settings->get())) {
            throw ValidationException::withMessages(['topic' => "This topic is in an excluded category: $excluded."]);
        }
        if ($problem = $ai->problem()) {
            throw ValidationException::withMessages(['topic' => NewsletterMessages::describe($problem)]);
        }
        if ($data['topic'] === null && $active = $this->openDraft()) {
            return response()->json(['run' => $active], 202);
        }
        $run = $pipeline->queue('manual', ['topic' => $data['topic'], 'angle' => $data['angle'] ?? null], null, $request->user()->id, 'manual:'.$data['key']);
        // The same form submission returns the run it already started.
        $run ??= (int) DB::table('newsletter_runs')->where('slot_key', 'manual:'.$data['key'])->value('id');

        return response()->json(['run' => $run], 202);
    }

    /** A draft without a topic that is still being written. Asking again follows it instead of paying twice. */
    private function openDraft(): ?int
    {
        $run = DB::table('newsletter_runs')->where('kind', 'manual')->whereIn('status', ['queued', 'running'])->where('created_at', '>=', now()->subMinutes(10))->orderByDesc('id')->get(['id', 'brief'])
            ->first(static fn (object $row): bool => blank(json_decode($row->brief ?? '[]', true)['topic'] ?? null));

        return $run ? (int) $run->id : null;
    }

    public function run(int $run): JsonResponse
    {
        $row = DB::table('newsletter_runs')->where('id', $run)->first();
        abort_unless($row, 404);

        return response()->json($this->runData($row));
    }

    public function review(Request $request): Response
    {
        $selected = $request->validate(['issue' => ['nullable', 'integer']])['issue'] ?? null;
        $issues = DB::table('newsletter_issues')->orderByRaw('COALESCE(published_at, publication_at, created_at) DESC')->orderByDesc('id')->paginate(12)->withQueryString();
        $issue = $selected ? DB::table('newsletter_issues')->where('id', $selected)->first() : ($issues->items()[0] ?? null);
        $gate = $this->settings->get()['confidence'];

        return Inertia::render('admin/NewsletterReviewQueue', [...$this->studio(), 'issue' => $issue ? $this->issueData($issue) : null,
            'issues' => ['data' => array_map(function (object $row) use ($gate): array {
                $draft = NewsletterReview::draft($row);

                return ['id' => $row->id, 'title' => $draft->title, 'category' => $draft->category, 'confidence' => $row->confidence, 'badge' => self::badge($row, $gate), 'at' => $row->published_at ?? $row->publication_at ?? $row->created_at];
            }, $issues->items()), 'total' => $issues->total(), 'page' => $issues->currentPage(), 'pages' => $issues->lastPage()]]);
    }

    public function edit(Request $request, NewsletterReview $review, int $issue): JsonResponse
    {
        $settings = $this->settings->get();
        $row = DB::table('newsletter_issues')->where('id', $issue)->first();
        abort_unless($row, 404);
        // Any configured topic is allowed, and an article may keep the topic it already has.
        $draft = NewsletterReview::draft($row);
        $topics = [...array_column($settings['topics'], 'name'), $draft->category];
        $types = DB::table('master_data_options')->where('category', 'newsletter_editorial_type')->where('is_active', true)->pluck('label')->all();
        $regions = array_column($settings['regions'], 'name');
        $data = $request->validate([
            'revision' => ['required', 'integer', 'min:1'], 'category' => ['required', 'string', Rule::in($topics)], 'title' => ['required', 'string', 'max:'.$settings['headline_max']],
            'editorial_type' => ['sometimes', 'nullable', 'string', 'max:100', Rule::in([...$types, $draft->editorial_type])],
            'geography' => ['sometimes', 'nullable', 'string', 'max:60', Rule::in([...$regions, $draft->geography])],
            'slug' => ['required', 'string', 'max:180'], 'summary' => ['required', 'string', 'max:600'], 'meta_description' => ['required', 'string', 'max:160'],
            'takeaways' => ['required', 'array', 'size:3'], 'takeaways.*' => ['required', 'string', 'max:300'], 'body_markdown' => ['required', 'string', 'max:30000'],
            'layout' => ['sometimes', Rule::in(['standard', ...NewsletterPresentation::LAYOUTS])],
            'tags' => ['sometimes', 'array', 'max:'.\App\Domain\Newsletter\Services\NewsletterTags::MAX], 'tags.*' => ['string', 'max:'.\App\Domain\Newsletter\Services\NewsletterTags::LENGTH],
            'references' => ['sometimes', 'array'], 'references.*' => ['string', 'distinct', Rule::in(\App\Domain\Newsletter\Services\NewsletterReferences::keys())],
        ], ['category.in' => 'Choose a topic from Backend Setup.', 'title.max' => 'Keep the headline within :max characters.', 'takeaways.*.required' => 'Fill in all three takeaways.', 'takeaways.*.max' => 'Keep each takeaway within :max characters.', 'tags.max' => 'Use at most :max tags.', 'tags.*.max' => 'Keep each tag within :max characters.', 'references.max' => 'Choose at most three references.'],
            ['category' => 'topic badge', 'title' => 'headline', 'summary' => 'standfirst', 'body_markdown' => 'article body', 'slug' => 'SEO slug']);
        if (! $review->update($issue, $data, (int) $data['revision'], $request->user()->id)) {
            return $this->conflict();
        }

        return $this->issueResponse($issue);
    }

    public function show(int $issue): JsonResponse
    {
        abort_unless(DB::table('newsletter_issues')->where('id', $issue)->exists(), 404);

        return $this->issueResponse($issue);
    }

    /** Render unsaved text for the private preview. Nothing is stored. */
    public function render(Request $request): JsonResponse
    {
        $html = NewsletterReview::html($request->validate(['body_markdown' => ['present', 'nullable', 'string', 'max:30000']])['body_markdown'] ?? '');

        return response()->json(['html' => $html, 'contents' => NewsletterPresentation::contents($html)]);
    }

    /** What must be fixed or confirmed before this exact revision can go live. */
    public function check(Request $request, NewsletterReview $review, int $issue): JsonResponse
    {
        $result = $review->inspect($issue, (int) $request->validate(['revision' => ['required', 'integer', 'min:1']])['revision'], $this->settings->get());

        return $result ? response()->json([...$result, 'issue' => $this->issueData(DB::table('newsletter_issues')->where('id', $issue)->first())]) : $this->conflict();
    }

    public function approve(Request $request, NewsletterReview $review, int $issue): JsonResponse
    {
        $data = $request->validate(['revision' => ['required', 'integer', 'min:1'], 'publication_at' => ['nullable', 'date_format:Y-m-d\TH:i'], 'override' => ['boolean']]);
        abort_unless(config('newsletter.enabled'), 409, NewsletterMessages::describe('NEWSLETTER_DISABLED'));
        $settings = $this->settings->get();
        $when = isset($data['publication_at']) ? CarbonImmutable::createFromFormat('!Y-m-d\TH:i', $data['publication_at'], $settings['timezone'])->utc() : null;
        if ($when?->isPast()) {
            throw ValidationException::withMessages(['publication_at' => 'Choose a future time, or publish now.']);
        }
        if (! $review->approve($issue, (int) $data['revision'], $when, $settings, $request->user()->id, $request->boolean('override'))) {
            return $this->conflict();
        }

        return $this->issueResponse($issue);
    }

    public function reject(Request $request, NewsletterReview $review, int $issue): JsonResponse
    {
        $review->reject($issue, $request->validate(['reason' => ['required', 'string', 'min:3', 'max:500']])['reason'], $request->user()->id);

        return $this->issueResponse($issue);
    }

    public function hold(Request $request, NewsletterReview $review, int $issue): JsonResponse
    {
        $review->hold($issue, $request->user()->id);

        return $this->issueResponse($issue);
    }

    /** Regenerate the hero visual, use the bundled fallback, or only test that the fallback would work. */
    public function cover(Request $request, NewsletterReview $review, AiAdminAccess $access, int $issue): JsonResponse
    {
        $action = $request->validate(['action' => ['required', 'in:retry,fallback,test']])['action'];
        $row = DB::table('newsletter_issues')->where('id', $issue)->first();
        abort_unless($row, 404);
        $file = NewsletterReview::fallbackCover($row->hero_style, growth: true);
        if ($action === 'test') {
            $enabled = $this->settings->get()['cover_fallback'];
            $access->audit($request->user()->id, 'newsletter.cover.fallback_test', 'newsletter_issues', $issue, null, ['available' => $file !== null, 'enabled' => $enabled], 'Newsletter fallback cover tested');

            return response()->json(['cover' => $file ? asset($file) : null, 'enabled' => $enabled]);
        }
        abort_unless(in_array($row->status, ['pending_review', 'published'], true), 409, 'The hero visual cannot be changed right now.');
        abort_if($action === 'retry' && ! config('newsletter.enabled'), 409, NewsletterMessages::describe('NEWSLETTER_DISABLED'));
        abort_if($action === 'fallback' && ! $file, 409, 'The fallback cover file is missing.');
        $changed = $review->cover($issue, null, $action === 'retry'
            ? ['status' => 'queued', 'error' => null, 'queued_at' => now()->toDateTimeString()] : ['status' => 'fallback', 'path' => null, 'error' => null]);
        abort_unless($changed, 409, 'A new hero visual is already being created.');
        if ($action === 'retry') {
            GenerateNewsletterCover::dispatch($issue)->onQueue(config('pm-ai.editorial_queue'));
        }

        return $this->issueResponse($issue);
    }

    public function preview(Request $request, ?int $issue = null): Response
    {
        $row = $issue ? DB::table('newsletter_issues')->where('id', $issue)->first() : null;
        abort_if($issue && ! $row, 404);
        $feed = DB::table('newsletter_issues')->where('status', 'published')->orderByDesc('published_at')->orderByDesc('id')->paginate(12)->withQueryString();
        $row ??= $feed->items()[0] ?? null;

        return Inertia::render('admin/NewsletterPreview', [...$this->studio(), 'issue' => $row ? $this->issueData($row) : null, 'view' => $request->query('view') === 'detail' ? 'detail' : 'feed',
            'publicPages' => (bool) config('newsletter.enabled'),
            'feed' => ['data' => array_map(static fn (object $item) => ['id' => $item->id, 'slug' => $item->slug, 'title' => $item->title, 'summary' => $item->summary, 'category' => $item->category, 'published_at' => $item->published_at, 'hero_alt' => $item->hero_alt,
                'cover' => self::coverUrl($item, '/admin/newsletter/issues/'.$item->id.'/cover?live=1&v='.crc32((string) $item->cover_path), growth: true)], $feed->items()), 'page' => $feed->currentPage(), 'pages' => $feed->lastPage()]]);
    }

    public function aiSetup(): Response
    {
        return Inertia::render('admin/NewsletterAiSetup', [...$this->studio(), 'readiness' => fn () => $this->readiness(), 'aiFeatures' => DB::table('ai_features')->whereIn('code', [NewsletterAi::SCAN, NewsletterAi::WRITE])->get(['code', 'model', 'enabled'])->keyBy('code')]);
    }

    /** Send one small, metered request through the saved connection. */
    public function testAi(NewsletterReadiness $readiness): JsonResponse
    {
        try {
            $tokens = $readiness->test();
        } catch (AiFailure $failure) {
            throw ValidationException::withMessages(['connection' => NewsletterMessages::describe($failure->safeCode)]);
        }

        return response()->json(['tokens' => $tokens, 'readiness' => $this->readiness()]);
    }

    public function activateAi(Request $request, NewsletterReadiness $readiness): JsonResponse
    {
        $readiness->activate((bool) $request->validate(['enabled' => ['required', 'boolean']])['enabled'], $request->user()->id);

        return response()->json(['readiness' => $this->readiness()]);
    }

    private function readiness(): array
    {
        return app(NewsletterReadiness::class)->get($this->settings->get());
    }

    public function coverImage(Request $request, int $issue)
    {
        $row = DB::table('newsletter_issues')->where('id', $issue)->first();
        abort_unless($row, 404);
        $path = ($request->boolean('live') ? $row : NewsletterReview::draft($row))->cover_path;
        abort_unless($path && Storage::disk('local')->exists($path), 404);

        return Storage::disk('local')->response($path, null, ['Content-Type' => 'image/webp', 'Cache-Control' => 'private, max-age=300', 'X-Content-Type-Options' => 'nosniff']);
    }

    public function logs(Request $request, NewsletterDedupe $dedupe): Response
    {
        $filters = $request->validate(['kind' => ['nullable', 'in:production,auto,manual,simulation'], 'result' => ['nullable', 'in:finished,attention,failed'], 'q' => ['nullable', 'string', 'max:100'], 'topic' => ['nullable', 'string', 'max:100']]);
        $like = static fn (string $text): string => '%'.addcslashes(mb_strtolower(trim($text)), '%_\\').'%';
        $runs = DB::table('newsletter_runs as r')->leftJoin('newsletter_issues as i', 'i.run_id', '=', 'r.id')
            ->when($filters['kind'] ?? null, fn ($query, $kind) => $query->whereIn('r.kind', $kind === 'production' ? ['auto', 'manual'] : [$kind]))
            ->when($filters['result'] ?? null, fn ($query, $result) => match ($result) {
                'failed' => $query->where('r.status', 'failed'),
                'attention' => $query->whereIn('r.outcome', ['review', 'held', 'skipped']),
                default => $query->whereIn('r.outcome', ['published', 'scheduled']),
            })
            ->when($filters['q'] ?? null, fn ($query, $q) => $query->where(fn ($inner) => $inner->whereRaw("LOWER(COALESCE(i.title, '')) LIKE ? ESCAPE '\\'", [$like($q)])->orWhereRaw("LOWER(COALESCE(r.brief, '')) LIKE ? ESCAPE '\\'", [$like($q)])))
            ->orderByDesc('r.id')->paginate(20, ['r.*', 'i.id as issue_id', 'i.title as issue_title']);
        $usage = GenerationUsage::forSubjects(['newsletter_run'], collect($runs->items())->pluck('id'));
        $settings = $this->settings->get();
        $memory = $dedupe->memory([...$settings, 'share_memory' => true], 'auto')->pluck('id');

        return Inertia::render('admin/NewsletterLogs', [...$this->studio(), 'filters' => (object) array_filter($filters, static fn ($value) => $value !== null),
            'runs' => ['data' => array_map(fn (object $run): array => $this->runData($run, $usage), $runs->items()), 'total' => $runs->total(), 'page' => $runs->currentPage(), 'pages' => $runs->lastPage()],
            'memory' => DB::table('newsletter_issues')->whereIn('id', $memory)->when($filters['topic'] ?? null, fn ($query, $topic) => $query->whereRaw("LOWER(title || ' ' || category) LIKE ? ESCAPE '\\'", [$like($topic)]))
                ->orderByDesc('id')->get(['id', 'title', 'entity_slug', 'category', 'mode', 'status', 'published_at', 'created_at']),
            'feeds' => DB::table('newsletter_feeds as f')->leftJoin('newsletter_sources as s', 's.feed_id', '=', 'f.id')->groupBy('f.id', 'f.label', 'f.url', 'f.last_checked_at', 'f.last_error')->orderBy('f.label')->selectRaw('f.id, f.label, f.url, f.last_checked_at, f.last_error, count(s.id) as headlines')->get(),
            'commentReports' => DB::table('newsletter_comment_reports as r')->join('newsletter_comments as c', 'c.id', '=', 'r.comment_id')->join('newsletter_issues as i', 'i.id', '=', 'c.article_id')->join('users as u', 'u.id', '=', 'r.user_id')
                ->where('r.status', 'pending')->orderBy('r.id')->limit(50)->get(['r.id', 'r.reason', 'r.created_at', 'c.body', 'i.title', 'i.slug', 'u.name as reporter']),
        ]);
    }

    public function reviewCommentReport(Request $request, int $report, AiAdminAccess $access): JsonResponse
    {
        $decision = $request->validate(['decision' => ['required', 'in:approved,rejected']])['decision'];
        InsightEngagement::reviewReport($report, $decision, $request->user()->id, 'newsletter');
        $access->audit($request->user()->id, 'newsletter.comment_report.review', 'newsletter_comment_reports', $report, null, ['decision' => $decision], 'Newsroom comment report reviewed');

        return response()->json(['status' => $decision]);
    }

    public function storeFeed(Request $request, NewsletterSources $sources, AiAdminAccess $access): JsonResponse
    {
        $data = $request->validate(['label' => ['required', 'string', 'max:120'], 'url' => ['required', 'string', 'max:500']]);
        $id = $sources->addFeed($data['label'], trim($data['url']), $request->user()->id);
        $access->audit($request->user()->id, 'newsletter.feed.create', 'newsletter_feeds', $id, null, $data, 'Newsletter feed approved');

        return response()->json(['id' => $id], 201);
    }

    public function destroyFeed(Request $request, AiAdminAccess $access, int $feed): JsonResponse
    {
        $row = DB::table('newsletter_feeds')->where('id', $feed)->first(['label', 'url']);
        abort_unless($row, 404);
        DB::transaction(function () use ($request, $access, $feed, $row): void {
            // Unused headlines leave with their feed. Used ones stay as publication evidence.
            DB::table('newsletter_sources')->where('feed_id', $feed)->whereNull('used_at')->delete();
            DB::table('newsletter_feeds')->where('id', $feed)->delete();
            $access->audit($request->user()->id, 'newsletter.feed.delete', 'newsletter_feeds', $feed, (array) $row, null, 'Newsletter feed removed');
        });

        return response()->json(['deleted' => true]);
    }

    /** Data for the shared studio header on every tab. */
    private function studio(): array
    {
        abort_unless(NewsletterSettings::installed(), 503, 'Run the newsletter database migrations first.');
        $record = $this->settings->record();

        return ['settings' => $this->settings->get($record), 'version' => (int) $record->version, ...$this->automation(), 'estimate' => $this->estimate->get(),
            'pendingReviews' => DB::table('newsletter_issues')->where('status', 'pending_review')->count()];
    }

    private function automation(): array
    {
        $record = $this->settings->record();
        $settings = $this->settings->get($record);
        $problem = app(NewsletterAi::class)->problem();

        return ['automation' => [
            'active' => (bool) $record->automation_active, 'pausedReason' => $record->paused_reason ? NewsletterMessages::describe($record->paused_reason) : null,
            'next' => $settings['mode'] === 'auto' ? NewsletterSchedule::next($settings)?->toIso8601String() : null, 'problem' => $problem ? NewsletterMessages::describe($problem) : null,
        ]];
    }

    private function conflict(): JsonResponse
    {
        return response()->json(['message' => 'Someone else changed this issue. Reload to see the latest version.'], 409);
    }

    private function issueResponse(int $issue): JsonResponse
    {
        return response()->json(['issue' => $this->issueData(DB::table('newsletter_issues')->where('id', $issue)->first())]);
    }

    /** Wording for the real workflow state. "Held" names the confidence only when confidence is the reason. */
    private static function badge(object $issue, int $gate): array
    {
        return match (true) {
            $issue->status === 'published' => ['label' => $issue->cover_status === 'fallback' ? 'Published (Fallback Cover)' : 'Published', 'tone' => 'green'],
            $issue->status === 'approved' => ['label' => 'Ready / Scheduled', 'tone' => 'green'],
            $issue->status === 'rejected' => ['label' => 'Rejected', 'tone' => 'red'],
            $issue->mode === 'manual' => ['label' => 'Manual Draft', 'tone' => 'blue'],
            default => ['label' => $issue->confidence < $gate ? "Held: Confidence $issue->confidence%" : 'Held: Needs Review', 'tone' => 'amber'],
        };
    }

    /** The newest saved content, including edits of a published article that are not live yet. */
    private function issueData(object $row): array
    {
        $issue = NewsletterReview::draft($row);
        $html = NewsletterReview::html($issue->body_markdown);

        return [
            ...array_intersect_key((array) $issue, array_flip(['id', 'mode', 'kind', 'status', 'category', 'geography', 'editorial_type', 'title', 'slug', 'summary', 'meta_description', 'body_markdown', 'confidence', 'hero_alt', 'hero_style', 'reject_reason', 'revision', 'publication_at', 'published_at', 'created_at', 'updated_at', 'has_changes'])),
            'takeaways' => json_decode($issue->takeaways, true) ?: [], 'sources' => json_decode($issue->sources, true) ?: [],
            'references' => \App\Domain\Newsletter\Services\NewsletterReferences::view(json_decode($issue->references ?? '[]', true) ?: []),
            'editorial_type_options' => DB::table('master_data_options')->where('category', 'newsletter_editorial_type')->where('is_active', true)->orderBy('sort_order')->orderBy('id')->pluck('label')->unique()->values(),
            'reference_options' => \App\Domain\Newsletter\Services\NewsletterReferences::options(), 'tags' => json_decode($issue->tags ?? '[]', true) ?: [], 'review_reasons' => json_decode($issue->review_reasons ?? '[]', true) ?: [],
            'html' => $html, 'contents' => NewsletterPresentation::contents($html), 'presentation' => NewsletterPresentation::view($issue->presentation, $issue->body_markdown), 'badge' => self::badge($row, $this->settings->get()['confidence']), 'cover_status' => $issue->cover_progress,
            'cover' => self::coverUrl($issue, '/admin/newsletter/issues/'.$issue->id.'/cover?v='.crc32((string) $issue->cover_path), growth: true), 'cover_message' => NewsletterMessages::describe($issue->cover_error) ?: null,
            'cover_usage' => GenerationUsage::forSubjects(['newsletter_image'], [$issue->id])[$issue->id] ?? null,
        ];
    }

    public static function coverUrl(object $issue, string $url, bool $growth = false): ?string
    {
        return match (true) {
            $issue->cover_status === 'fallback' => ($file = NewsletterReview::fallbackCover($issue->hero_style, growth: $growth)) ? asset($file) : null,
            // While a replacement is on its way the image already in use stays visible.
            in_array($issue->cover_status, ['ready', 'queued', 'running'], true) && $issue->cover_path !== null => $url,
            default => null,
        };
    }

    private function runData(object $run, ?array $usage = null): array
    {
        $usage ??= GenerationUsage::forSubjects(['newsletter_run'], [$run->id]);
        $brief = json_decode($run->brief ?? '[]', true) ?: [];
        $stages = json_decode($run->stages ?? '[]', true) ?: [];
        if ($run->status !== 'running') {
            // An interrupted run can leave its last step marked as working.
            $stages = array_values(array_filter($stages, static fn ($stage) => ! ($stage['running'] ?? false)));
        }

        return ['id' => $run->id, 'kind' => $run->kind, 'status' => $run->status, 'outcome' => $run->outcome, 'topic' => $brief['topic'] ?? null, 'scenario' => $brief['scenario'] ?? null, 'stages' => $stages,
            'message' => NewsletterMessages::describe($run->error_code) ?: null, 'tokens' => $run->scan_tokens + $run->write_tokens, 'usage' => $usage[$run->id] ?? null, 'slot_at' => $run->slot_at, 'created_at' => $run->created_at,
            'issue_id' => $run->issue_id ?? DB::table('newsletter_issues')->where('run_id', $run->id)->value('id'), 'issue_title' => $run->issue_title ?? null];
    }
}
