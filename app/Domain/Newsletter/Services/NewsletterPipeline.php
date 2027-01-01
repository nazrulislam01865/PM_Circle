<?php

namespace App\Domain\Newsletter\Services;

use App\Domain\AI\Support\AiFailure;
use App\Domain\AI\Services\EditorialImageConnection;
use App\Domain\Newsletter\Jobs\GenerateNewsletterCover;
use App\Domain\Newsletter\Jobs\RunNewsletterPipeline;
use Carbon\CarbonImmutable;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Throwable;

/** Collect, screen for free, scan cheaply, write once, then publish on schedule or hold for review. */
final class NewsletterPipeline
{
    /** No new paid attempt starts after this many seconds, so the job ends before the queue retries it. */
    private const TIME_BUDGET = 90;

    private array $stages = [];

    private ?int $active = null;

    public function __construct(
        private readonly NewsletterSettings $settings, private readonly NewsletterSources $sources,
        private readonly NewsletterDedupe $dedupe, private readonly NewsletterAi $ai, private readonly NewsletterReview $review,
    ) {}

    /** The unique slot key makes one scheduled slot start at most once. */
    public function queue(string $kind, array $brief, ?CarbonImmutable $slot = null, ?int $actor = null, ?string $key = null): ?int
    {
        $id = DB::transaction(function () use ($kind, $brief, $slot, $actor, $key): ?int {
            $inserted = DB::table('newsletter_runs')->insertOrIgnore([
                'uuid' => $uuid = (string) Str::uuid(), 'kind' => $kind, 'slot_key' => $key ?? ($slot ? NewsletterSchedule::key($slot) : null), 'slot_at' => $slot, 'status' => 'queued',
                'brief' => json_encode($brief, JSON_THROW_ON_ERROR), 'settings_version' => $this->settings->record()->version, 'created_by' => $actor, 'created_at' => now(), 'updated_at' => now(),
            ]);

            return $inserted ? (int) DB::table('newsletter_runs')->where('uuid', $uuid)->value('id') : null;
        });
        if ($id !== null) {
            RunNewsletterPipeline::dispatch($id)->onQueue(config('pm-ai.editorial_queue'));
        }

        return $id;
    }

    public function run(int $id): void
    {
        $this->stages = [];
        $claimed = DB::table('newsletter_runs')->where('id', $id)->where('status', 'queued')->update(['status' => 'running', 'started_at' => now(), 'updated_at' => now()]);
        if (! $claimed) {
            return;
        }
        $this->active = $id;
        $run = DB::table('newsletter_runs')->where('id', $id)->first();
        $record = $this->settings->record();
        $settings = $this->settings->get($record);
        $auto = $run->kind === 'auto';
        // The run follows the settings saved now, which may be newer than when it was queued.
        DB::table('newsletter_runs')->where('id', $id)->update(['settings_version' => $record->version]);
        try {
            if ($auto && (! $record->automation_active || $settings['mode'] !== 'auto')) {
                $this->finish($run, 'skipped', 'AUTOMATION_PAUSED');

                return;
            }
            if ($problem = $this->ai->problem()) {
                throw new AiFailure($problem, 503);
            }
            $slot = $run->slot_at ? CarbonImmutable::parse($run->slot_at, 'UTC') : null;
            if ($slot && NewsletterSchedule::postsOn($settings, $slot) >= $settings['max_posts_per_day']) {
                $this->stage('Daily cap', 'The daily post limit is already used.');
                $this->finish($run, 'skipped', 'DAILY_CAP_REACHED');

                return;
            }
            // A draft without a topic picks its story like a scheduled slot, but only scheduled runs can publish.
            $auto || blank(json_decode($run->brief, true)['topic'] ?? null) ? $this->automatic($run, $settings, $slot) : $this->manual($run, $settings);
        } catch (AiFailure $failure) {
            $this->fail($run, $failure->safeCode, $settings);
        } catch (Throwable $failure) {
            report($failure);
            $this->fail($run, 'PIPELINE_ERROR', $settings);
        }
    }

    private function automatic(object $run, array $settings, ?CarbonImmutable $slot): void
    {
        $started = microtime(true);
        $this->begin('Collect feeds', 'Reading the news feeds...');
        $collected = $this->sources->collect();
        $this->stage('Collect feeds', $collected['feeds'].' feeds read, '.$collected['added'].' new headlines'.($collected['failed'] ? ', '.$collected['failed'].' unavailable' : '').'.');
        $memory = $this->dedupe->memory($settings, $run->kind);
        $screen = $this->sources->candidates($settings, $memory);
        $this->stage('Free checks', self::screening($screen));
        [$preferred, $allowed] = $this->categories($settings);
        $pick = $screen['candidates']->isEmpty() ? null : $this->scan($run, $settings, $screen['candidates'], $memory, $allowed, $preferred);
        if ($pick === null) {
            if ($settings['fallback'] !== 'evergreen') {
                // Whoever asked for a draft sees the outcome, so only a scheduled slot alerts administrators.
                $notify = $settings['fallback'] === 'notify' && $run->kind === 'auto';
                $this->stage('Fallback', $run->kind !== 'auto' ? 'No draft written, because step 3 is not set to write an evergreen guide.' : ($notify ? 'Slot held and administrators alerted.' : 'Slot skipped.'), warning: true);
                if ($notify) {
                    NewsletterNotifier::send('held:'.$run->id, 'Newsletter slot held', 'No fresh story passed the checks for this slot. Create a draft or leave it empty.');
                }
                $this->finish($run, $notify ? 'held' : 'skipped', 'NO_FRESH_STORY');

                return;
            }
            $this->stage('Fallback', 'Writing an evergreen guide instead.');
        }
        $this->write($run, $settings, $memory, [
            'kind' => $pick ? 'news' : 'evergreen', 'category' => $pick['category'] ?? $preferred, 'sources' => $pick['sources'] ?? [],
            'relevance' => $pick['relevance'] ?? 100, 'reasons' => $pick['reasons'] ?? [], 'topic' => null, 'angle' => null, 'entity' => $pick['entity'] ?? null,
        ], $slot, $started);
    }

    private function manual(object $run, array $settings): void
    {
        $started = microtime(true);
        $brief = json_decode($run->brief, true, 512, JSON_THROW_ON_ERROR);
        $memory = $this->dedupe->memory($settings, 'manual');
        $reasons = [];
        $nearest = NewsletterDedupe::nearest($brief['topic'], $memory);
        // A person asked for this topic, so a repeat is reported for review rather than blocked.
        if ($nearest['score'] >= $settings['similarity']) {
            $reasons[] = 'Similar to a recent issue: '.$nearest['title'];
        }
        $this->begin('Collect feeds', 'Reading the news feeds...');
        $collected = $this->sources->collect();
        $this->stage('Collect feeds', $collected['feeds'].' feeds read, '.$collected['added'].' new headlines.');
        // Offer the headlines closest to the requested topic as possible evidence. The person chose the topic, so a
        // covered one is not filtered out here; every other rule applies as configured.
        $screen = $this->sources->candidates([...$settings, 'breaking' => true], $memory, 200);
        $candidates = $screen['candidates']->map(fn ($row) => [NewsletterDedupe::overlap($brief['topic'].' '.($brief['angle'] ?? ''), $row->title.' '.$row->snippet), $row])
            ->filter(fn ($pair) => $pair[0] >= 15)->sortByDesc(fn ($pair) => $pair[0])->take(8)->map(fn ($pair) => $pair[1])->values();
        $this->stage('Free checks', $candidates->count().' of '.$screen['checked'].' stored headlines relate to this topic.');
        [$preferred, $allowed] = $this->categories([...$settings, 'rotation' => false]);
        $pick = $candidates->isEmpty() ? null : $this->scan($run, $settings, $candidates, $memory, $allowed, $preferred, $brief['topic']);
        if (! $pick) {
            $reasons[] = 'No supporting source was found, so the draft is a general guide.';
        }
        $this->write($run, $settings, $memory, [
            'kind' => $pick ? 'news' : 'evergreen', 'category' => $pick['category'] ?? $this->closest($brief['topic'], $allowed), 'sources' => $pick['sources'] ?? [],
            'relevance' => $pick['relevance'] ?? 100, 'reasons' => [...$reasons, ...($pick['reasons'] ?? [])], 'topic' => $brief['topic'], 'angle' => $brief['angle'] ?? null, 'entity' => null,
        ], null, $started);
    }

    /** Round-robin: the next active topic after the last one used, never the same one twice in a row. */
    public function categories(array $settings): array
    {
        $active = NewsletterSettings::active($settings, 'topics');
        if (! $settings['rotation'] || count($active) < 2) {
            return [$active[0], $active];
        }
        $last = DB::table('newsletter_issues')->whereIn('status', ['pending_review', 'approved', 'published'])->orderByDesc('id')->value('category');
        $position = array_search($last, $active, true);
        if ($position === false) {
            return [$active[0], $active];
        }

        return [$active[($position + 1) % count($active)], array_values(array_diff($active, [$last]))];
    }

    private function closest(string $topic, array $categories): string
    {
        return collect($categories)->sortByDesc(fn ($name) => count(array_intersect(explode('-', Str::slug($name)), explode('-', Str::slug($topic)))))->first();
    }

    /** Stage 1. The model ranks; the server still enforces every rule on its answer. */
    private function scan(object $run, array $settings, Collection $candidates, Collection $memory, array $allowed, string $preferred, ?string $topic = null): ?array
    {
        $context = [
            'candidates' => $candidates->map(fn ($row, $index) => ['number' => $index + 1, 'headline' => $row->title, 'snippet' => Str::words($row->snippet, 45, ''), 'publisher' => $row->domain, 'date' => substr($row->published_at, 0, 10)])->values()->all(),
            'allowed_categories' => $allowed, 'preferred_category' => $preferred, 'excluded_subjects' => NewsletterSettings::active($settings, 'exclusions'),
            'recently_covered' => $memory->take(25)->pluck('title')->all(), 'audiences' => NewsletterSettings::active($settings, 'audiences'), 'regions' => NewsletterSettings::active($settings, 'regions'),
            ...($topic !== null ? ['requested_topic' => $topic] : []),
        ];
        $response = $this->attempt($run, NewsletterAi::SCAN, $context, $settings['max_retries'], microtime(true));
        $entities = $memory->pluck('entity_slug')->flip();
        $rejected = [];
        $accepted = [];
        foreach (array_slice($response['result']['ranked'], 0, 3) as $item) {
            $row = $candidates->get($item['index'] - 1);
            if (! $row || isset($accepted[$row->id])) {
                continue;
            }
            $covered = $row->covered || $item['similarity'] >= $settings['similarity'] || $entities->has(NewsletterDedupe::entity($item['entity']));
            $breaking = $covered && $settings['breaking'] && $item['breaking'];
            $reason = match (true) {
                ! in_array($item['category'], $allowed, true) => 'category not allowed',
                ! $item['safe'] => 'excluded subject',
                $topic === null && $covered && ! $breaking => 'repeats a recent topic',
                default => null,
            };
            if ($reason === 'excluded subject') {
                $this->sources->reject((int) $row->id, 'unsafe');
            }
            if ($reason === null && $settings['verified_urls'] && ! $this->sources->live($row->canonical_url)) {
                $reason = 'source page unavailable';
                $this->sources->reject((int) $row->id, 'dead_url');
            }
            if ($reason !== null) {
                $rejected[] = Str::limit($row->title, 70).' ('.$reason.')';

                continue;
            }
            $accepted[$row->id] = ['row' => $row, 'item' => $item, 'breaking' => $breaking];
            // One story per automatic issue; a requested topic may combine its supporting sources.
            if ($topic === null) {
                break;
            }
        }
        $this->stage('Stage 1: scan', $accepted ? 'Selected "'.Str::limit(reset($accepted)['row']->title, 90).'".' : 'No candidate passed.'.($rejected ? ' Rejected: '.implode('; ', $rejected).'.' : ''), $response['tokens']);
        if (! $accepted) {
            return null;
        }
        $first = reset($accepted);

        return [
            'category' => $first['item']['category'], 'entity' => $first['item']['entity'], 'relevance' => $first['item']['relevance'],
            'sources' => array_values(array_map(static fn ($pick) => ['id' => (int) $pick['row']->id, 'url' => $pick['row']->canonical_url, 'publisher' => $pick['row']->domain, 'title' => $pick['row']->title, 'snippet' => $pick['row']->snippet, 'date' => substr($pick['row']->published_at, 0, 10),
                ...($settings['verified_urls'] ? ['live' => true, 'checked_at' => now('UTC')->toIso8601String()] : [])], $accepted)),
            'reasons' => $first['breaking'] ? ['Breaking-update exception used for a recently covered topic.'] : [],
        ];
    }

    /** Stage 2. One structured call, repeated only when the answer fails a check that a rewrite can fix. */
    private function write(object $run, array $settings, Collection $memory, array $plan, ?CarbonImmutable $slot, float $started): void
    {
        // Never ask for pictures that cannot be made.
        $pictures = app(EditorialImageConnection::class)->ready() ? NewsletterPictures::limit($settings) : 0;
        $context = [
            'kind' => $plan['kind'], 'category' => $plan['category'], 'word_range' => $settings['word_range'], 'headline_max_characters' => $settings['headline_max'],
            'audiences' => NewsletterSettings::active($settings, 'audiences'), 'regions' => NewsletterSettings::active($settings, 'regions'), 'today' => now($settings['timezone'])->toDateString(),
            'sources' => array_map(static fn ($source) => array_diff_key($source, ['id' => 1, 'url' => 1, 'live' => 1, 'checked_at' => 1]), $plan['sources']),
            'recent_titles' => $memory->take(25)->pluck('title')->all(), 'excluded_subjects' => NewsletterSettings::active($settings, 'exclusions'),
            // What this article must carry, from Backend Setup. The checks in problems() hold the model to it.
            'enrichment' => ['tags' => $settings['tags'], 'references' => $settings['references'], 'visuals' => $settings['visuals'], 'pictures' => $pictures],
            ...($settings['references'] ? ['reference_options' => NewsletterReferences::options()] : []),
            ...array_filter(['requested_topic' => $plan['topic'], 'requested_angle' => $plan['angle']]),
        ];
        $problems = $missing = [];
        for ($attempt = 0; $attempt <= $settings['max_retries']; $attempt++) {
            if ($attempt > 0 && microtime(true) - $started > self::TIME_BUDGET) {
                break;
            }
            $fixes = [...$problems, ...$missing];
            try {
                $response = $this->attempt($run, NewsletterAi::WRITE, $fixes ? [...$context, 'fix_these_problems' => $fixes] : $context, $settings['max_retries'] - $attempt, $started);
            } catch (AiFailure $failure) {
                if ($attempt === 0) {
                    throw $failure;
                }
                // The earlier draft is complete and paid for, so a failed rewrite never discards it.
                $this->stage('Stage 2: write', 'The rewrite failed, so the previous draft is kept.', warning: true);
                break;
            }
            $draft = $response['result'];
            $draft['body_markdown'] = NewsletterPictures::suggested(NewsletterCallout::unquote($draft['body_markdown']), $pictures);
            $problems = $this->problems($draft, $settings, $memory, $plan);
            // Missing tags or malformed visuals may merit a bounded rewrite. Missing visuals alone use the safe fallback below.
            $missing = self::enrichment($draft, $settings);
            $fixes = [...$problems, ...$missing];
            $this->stage('Stage 2: write', $fixes ? 'Draft needs changes: '.implode(' ', $fixes) : 'Article written and checked.', $response['tokens'], (bool) $fixes);
            if (! $fixes) {
                break;
            }
        }
        if ($missing) {
            $this->stage('Enrichment', 'Kept without: '.implode(' ', $missing).' Tags and references fall back to the topic when missing.', null, true);
        }
        // Default visual policy: no extra paid call just because a valid draft has
        // no visual. Retain the actual article, add a trusted qualitative roadmap
        // from the existing text, or flag it for review if no safe visual is possible.
        if ($settings['visuals'] === 'always' && ! NewsletterCallout::hasRenderableVisual($draft['body_markdown'])) {
            $enriched = $problems === [] ? NewsletterCallout::ensureVisual($draft, $plan['sources']) : null;
            if ($enriched !== null) {
                $draft['body_markdown'] = $enriched;
                $this->stage('Article visuals', 'The writer returned no body visual. Added a qualitative visual using the article’s own text.');
            } else {
                $problems[] = 'No usable body visual was returned. Add a relevant table, diagram, chart or checklist before release.';
                $this->stage('Article visuals', 'No safe visual was available. Sent to editorial review.', null, true);
            }
        }
        // Remaining problems never discard a paid draft; a person decides.
        $reasons = [...$plan['reasons'], ...$problems];
        if ($settings['verified_urls'] && $plan['kind'] === 'news' && ! $plan['sources']) {
            $reasons[] = 'No live source supports this article.';
        }
        $confidence = min($plan['relevance'], $draft['confidence']);
        if ($confidence < $settings['confidence']) {
            $reasons[] = "Confidence $confidence% is below the $settings[confidence]% gate.";
        }
        $release = $run->kind === 'auto' && ! $reasons;
        $issue = $this->review->create($run, $settings, $plan, $draft, $confidence, $reasons, $release ? ($slot ?? CarbonImmutable::now()) : null);
        if ($settings['ai_layout']) {
            $layout = NewsletterPresentation::normalize($draft['presentation'] ?? null);
            $this->stage('Page layout', $layout ? 'The AI chose the '.$layout['layout'].' layout.' : 'No usable layout was returned, so the standard layout is used.');
        }
        $this->stage('Confidence gate', $release ? "Confidence $confidence%. Approved for its slot." : 'Sent to the review queue.');
        if ($settings['hero']) {
            $this->stage('Hero image', 'Queued.');
            GenerateNewsletterCover::dispatch($issue)->onQueue(config('pm-ai.editorial_queue'));
        }
        if ($count = count(NewsletterPictures::blocks($draft['body_markdown']))) {
            $this->stage('Article pictures', $count.($count === 1 ? ' picture' : ' pictures').($settings['hero'] ? ' will be made to match the cover.' : ' queued.'));
            // With a cover on its way, the cover job starts them.
            NewsletterPictures::start($issue);
        }
        if (! $release && $run->kind === 'auto') {
            NewsletterNotifier::send('review:'.$issue, 'Newsletter issue needs review', implode(' ', $reasons), '/admin/newsletter/review?issue='.$issue);
        }
        $this->finish($run, $release ? 'scheduled' : 'review');
    }

    /** Retry only definite failures. An unknown provider outcome may have been charged, so it is never resent. */
    private function attempt(object $run, string $code, array $context, int $retries, float $started): array
    {
        $column = $code === NewsletterAi::SCAN ? 'scan_tokens' : 'write_tokens';
        while (true) {
            $code === NewsletterAi::SCAN
                ? $this->begin('Stage 1: scan', 'Ranking the headlines...')
                : $this->begin('Stage 2: write', isset($context['fix_these_problems']) ? 'Rewriting the article to fix the points above...' : 'Writing the article...');
            try {
                $response = $this->ai->call($code, $context, (int) $run->id, $code === NewsletterAi::WRITE);
                DB::table('newsletter_runs')->where('id', $run->id)->increment($column, $response['tokens']);

                return $response;
            } catch (AiFailure $failure) {
                $retry = $failure->retrySafe || in_array($failure->safeCode, ['INVALID_AI_RESPONSE', 'INCOMPLETE_AI_RESPONSE', 'OUTPUT_TRUNCATED', 'INVALID_PROVIDER_RESPONSE', 'PROVIDER_REJECTED_REQUEST'], true);
                // An unusable answer was still metered, so its tokens count.
                $used = $failure->usage ? (int) $failure->usage['input_tokens'] + (int) $failure->usage['output_tokens'] : 0;
                if ($used > 0) {
                    DB::table('newsletter_runs')->where('id', $run->id)->increment($column, $used);
                }
                $this->stage($code === NewsletterAi::SCAN ? 'Stage 1: scan' : 'Stage 2: write', 'Attempt failed: '.$failure->safeCode.'.', $used ?: null, true);
                if (! $retry || $retries-- <= 0 || microtime(true) - $started > self::TIME_BUDGET) {
                    throw $failure;
                }
            }
        }
    }

    /** Deterministic quality checks, phrased so that the writer can act on them. */
    private function problems(array $draft, array $settings, Collection $memory, array $plan): array
    {
        [$minimum, $maximum] = array_map('intval', explode('-', $settings['word_range']));
        $words = NewsletterReview::words($draft['body_markdown']);
        $problems = [];
        // Models count words loosely; ten percent either way still reads as the chosen length.
        if ($words < $minimum * .9 || $words > $maximum * 1.1) {
            $problems[] = "The body has $words words; keep it within $minimum to $maximum.";
        }
        if (mb_strlen($draft['title']) > $settings['headline_max']) {
            $problems[] = 'The headline is longer than '.$settings['headline_max'].' characters.';
        }
        if (count($draft['takeaways']) < 3) {
            $problems[] = 'Give three takeaways.';
        }
        // An SVG namespace declaration is not a link; anything else that looks like one is.
        if (preg_match('~https?://|www\.|!\[~i', preg_replace('~\sxmlns(?::\w+)?="[^"]*"~i', '', $draft['body_markdown']) ?? '')) {
            $problems[] = 'Remove links and images from the body.';
        }
        if ($settings['visuals'] !== 'off' && NewsletterCallout::malformedVisuals($draft['body_markdown'])) {
            $problems[] = 'A structured visual did not render. Follow the exact Markdown marker format and valid row limits.';
        }
        if ($reason = NewsletterCallout::visualProblem($draft['body_markdown'], $plan['sources'], $settings['visuals'])) {
            $problems[] = $reason;
        }
        if ($excluded = NewsletterDedupe::excluded($draft['title'].' '.$draft['summary'], $settings)) {
            $problems[] = "The article touches an excluded subject: $excluded.";
        }
        $nearest = NewsletterDedupe::nearest($draft['title'], $memory);
        if ($plan['topic'] === null && ! $plan['reasons'] && $nearest['score'] >= $settings['similarity']) {
            $problems[] = 'The headline is too close to a recent issue: '.$nearest['title'].'.';
        }

        return $problems;
    }

    /** Validate requested tags and any chart that the writer actually chose. */
    private static function enrichment(array $draft, array $settings): array
    {
        $problems = [];
        $body = $draft['body_markdown'];
        if ($settings['tags'] && count(NewsletterTags::normalize($draft['tags'] ?? [])) < NewsletterTags::MIN) {
            $problems[] = 'Give three to six short topic tags, each at most '.NewsletterTags::LENGTH.' characters.';
        }
        if ($settings['visuals'] === 'off') {
            return $problems;
        }
        $hasChart = stripos($body, '<svg') !== false;
        if ($hasChart && ! NewsletterReview::chartRenders($body)) {
            $problems[] = 'The chart could not be read. Use only well-formed <svg>, <rect>, <line>, <polyline>, <circle> and <text> tags with quoted attributes, every tag closed, no style or script.';
        } elseif ($hasChart && NewsletterFlowDiagram::hasLongLabel($body)) {
            $problems[] = 'Shorten every diagram box label to one to four words (at most '.NewsletterFlowDiagram::LABEL_LIMIT.' characters); the prose explains each step.';
        }

        return $problems;
    }

    private static function screening(array $screen): string
    {
        $labels = ['used_url' => 'already used', 'repeated_topic' => 'repeat a recent topic', 'excluded' => 'excluded subject', 'domain_cap' => 'over the domain limit'];
        $skipped = collect($screen['skipped'])->filter()->map(fn ($count, $key) => $count.' '.$labels[$key])->implode(', ');

        return $screen['candidates']->count().' of '.$screen['checked'].' fresh headlines passed'.($skipped ? ' ('.$skipped.')' : '').'.';
    }

    /** Saved as it happens, so an open page can follow the run. */
    private function stage(string $name, string $detail, ?int $tokens = null, bool $warning = false): void
    {
        $this->stages[] = ['name' => $name, 'detail' => $detail, 'tokens' => $tokens, ...($warning ? ['warning' => true] : [])];
        $this->store($this->stages);
    }

    /** Shows a slow step while it works. The next stage() call replaces it, so it never stays in the finished log. */
    private function begin(string $name, string $detail): void
    {
        $this->store([...$this->stages, ['name' => $name, 'detail' => $detail, 'tokens' => null, 'running' => true]]);
    }

    private function store(array $stages): void
    {
        DB::table('newsletter_runs')->where('id', $this->active)->where('status', 'running')->update(['stages' => json_encode($stages, JSON_THROW_ON_ERROR), 'updated_at' => now()]);
    }

    private function finish(object $run, string $outcome, ?string $code = null, string $status = 'completed'): void
    {
        DB::table('newsletter_runs')->where('id', $run->id)->where('status', 'running')->update(['status' => $status, 'outcome' => $outcome, 'error_code' => $code, 'stages' => json_encode($this->stages, JSON_THROW_ON_ERROR), 'finished_at' => now(), 'updated_at' => now()]);
    }

    private function fail(object $run, string $code, array $settings): void
    {
        $this->stage('Stopped', NewsletterMessages::describe($code), warning: true);
        $this->finish($run, 'failed', $code, 'failed');
        NewsletterNotifier::send('failed:'.$run->id, 'Newsletter run failed', NewsletterMessages::describe($code));
        if ($run->kind === 'auto') {
            $this->breaker($code);
        }
    }

    /** Pause scheduled publishing after repeated failures, or at once when the monthly cap is reached. */
    public function breaker(string $code): void
    {
        $recent = DB::table('newsletter_runs')->where('kind', 'auto')->whereIn('status', ['completed', 'failed'])
            ->where('created_at', '>=', $this->settings->record()->automation_changed_at ?? '1970-01-01')->orderByDesc('id')->limit(config('newsletter.failure_limit'))->pluck('status');
        $capped = $code === 'NEWSLETTER_MONTHLY_BUDGET_REACHED';
        if (! $capped && ($recent->count() < config('newsletter.failure_limit') || $recent->contains('completed'))) {
            return;
        }
        $reason = $capped ? 'MONTHLY_CAP' : 'REPEATED_FAILURES';
        $this->settings->setAutomation(false, null, $reason);
        NewsletterNotifier::send('paused:'.$reason.':'.now()->format('YmdHi'), 'Newsletter automation paused', NewsletterMessages::describe($reason), '/admin/newsletter');
    }
}
