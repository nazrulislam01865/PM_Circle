<?php

namespace App\Domain\Newsletter\Services;

use App\Domain\AI\Services\AiAdminAccess;
use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;

/** Issue lifecycle: pending review, approved (scheduled), published or rejected. */
final class NewsletterReview
{
    /** A publication never waits longer than this for its hero image. */
    private const COVER_WAIT_MINUTES = 10;

    /** Content that belongs to a revision. */
    private const FIELDS = ['editorial_type', 'geography', 'category', 'title', 'slug', 'summary', 'meta_description', 'takeaways', 'body_markdown', 'presentation', 'tags', 'references'];

    public function __construct(private readonly AiAdminAccess $access, private readonly NewsletterHttp $http) {}

    public static function words(string $markdown): int
    {
        // Chart markup and table rules are not prose, so they do not count towards the length.
        $markdown = NewsletterPictures::strip($markdown);
        $markdown = preg_replace('~<svg\b.*?</svg>~is', ' ', $markdown) ?? $markdown;

        return count(preg_split('/\s+/u', trim(preg_replace('/[#*_>`~|:\-]+/', ' ', strip_tags($markdown)) ?? ''), -1, PREG_SPLIT_NO_EMPTY) ?: []);
    }

    /**
     * Markdown to safe HTML: unsafe links are dropped and markdown images are not allowed (the hero
     * visual is a separate, server-controlled pipeline). Raw HTML -- GFM tables and a small inline-SVG
     * allow-list for statistics charts/graphs -- passes through {@see NewsletterArticleSanitizer}, which
     * fails closed: unparseable or unrecognized markup is removed rather than ever published unsanitized.
     *
     * @param  array<int, string>  $pictures  web address of each picture that may be shown; any other picture is left out
     */
    public static function html(string $markdown, array $pictures = []): string
    {
        [$markdown, $figures] = NewsletterPictures::mark($markdown, $pictures);
        $markdown = self::prepare($markdown);
        $html = NewsletterArticleSanitizer::clean(Str::markdown($markdown, ['html_input' => 'allow', 'allow_unsafe_links' => false]));
        if ($html === null) {
            // The raw HTML in this revision could not be parsed safely: fall back to the strict baseline.
            $html = Str::markdown($markdown, ['html_input' => 'strip', 'allow_unsafe_links' => false]);
        }
        $html = NewsletterPictures::place($html, $figures);
        $section = 0;

        return preg_replace_callback('/<h2>/', static function () use (&$section): string {
            return '<h2 id="section-'.(++$section).'">';
        }, $html) ?? $html;
    }

    /**
     * Markdown images become their alt text. Each inline SVG is made one Markdown HTML block: blank lines and
     * indentation inside it would otherwise split it into paragraphs or code, and the chart would be lost.
     */
    private static function prepare(string $markdown): string
    {
        $markdown = preg_replace('/!\[([^\]]*)\]\([^)]*\)/', '$1', $markdown) ?? '';

        return preg_replace_callback('~<svg\b.*?</svg>~is', static function (array $match): string {
            $lines = array_filter(array_map('trim', preg_split('/\R/u', $match[0]) ?: []), static fn (string $line): bool => $line !== '');

            return "\n\n".implode("\n", $lines)."\n\n";
        }, $markdown) ?? $markdown;
    }

    /** True when every inline chart in the body survives sanitizing, so the reader sees it rather than nothing. A step flow shown as a list counts. */
    public static function chartRenders(string $markdown): bool
    {
        $html = NewsletterArticleSanitizer::clean(Str::markdown(self::prepare($markdown), ['html_input' => 'allow', 'allow_unsafe_links' => false]));

        return $html !== null && substr_count(strtolower($html), '<svg') + substr_count($html, '<figure class="'.NewsletterFlowDiagram::CLASS_NAME.' ') === substr_count(strtolower($markdown), '<svg');
    }

    /** Tags and references as stored: JSON lists, kept the same shape everywhere so unchanged edits compare equal. */
    public static function lists(array $settings, array $tags, array $references, string $category): array
    {
        return [
            'tags' => json_encode($settings['tags'] ? NewsletterTags::withFallback(NewsletterTags::normalize($tags), $category) : NewsletterTags::normalize($tags), JSON_THROW_ON_ERROR),
            'references' => json_encode($settings['references'] ? NewsletterReferences::withFallback(NewsletterReferences::normalize($references), $category) : NewsletterReferences::normalize($references), JSON_THROW_ON_ERROR),
        ];
    }

    public function create(object $run, array $settings, array $plan, array $draft, int $confidence, array $reasons, ?CarbonImmutable $publication): int
    {
        return DB::transaction(function () use ($run, $settings, $plan, $draft, $confidence, $reasons, $publication): int {
            $seo = $settings['auto_seo'];
            $title = Str::limit($draft['title'], 197, '...');
            $fields = [
                'category' => $plan['category'],
                'title' => $title, 'slug' => $this->slug(($seo ? Str::slug($draft['seo_slug']) : '') ?: Str::slug($title)), 'summary' => Str::limit($draft['summary'], 600, '...'),
                'meta_description' => Str::limit($seo ? $draft['meta_description'] : $draft['summary'], 155, '...'),
                'takeaways' => json_encode(array_slice($draft['takeaways'], 0, 3), JSON_THROW_ON_ERROR), 'body_markdown' => $draft['body_markdown'],
                'presentation' => $settings['ai_layout'] && ($layout = NewsletterPresentation::normalize($draft['presentation'] ?? null)) ? json_encode($layout, JSON_THROW_ON_ERROR) : null,
                ...self::lists($settings, $settings['tags'] ? ($draft['tags'] ?? []) : [], $settings['references'] ? ($draft['reference_keys'] ?? []) : [], $plan['category']),
            ];
            $id = DB::table('newsletter_issues')->insertGetId([
                ...$fields, 'run_id' => $run->id, 'mode' => $run->kind === 'auto' ? 'auto' : 'manual', 'kind' => $plan['kind'],
                'status' => $publication ? 'approved' : 'pending_review', 'entity_slug' => NewsletterDedupe::entity($plan['entity'] ?? $draft['entity']),
                'sources' => json_encode(array_map(static fn ($source) => array_intersect_key($source, ['url' => 1, 'publisher' => 1, 'title' => 1, 'date' => 1, 'live' => 1, 'checked_at' => 1]), $plan['sources']), JSON_THROW_ON_ERROR),
                'confidence' => $confidence, 'review_reasons' => json_encode(array_values($reasons), JSON_THROW_ON_ERROR), 'hero_alt' => Str::limit($draft['hero_alt'], 190, ''), 'hero_style' => $settings['hero_style'],
                'cover_status' => $settings['hero'] ? 'queued' : 'none', 'cover_queued_at' => $settings['hero'] ? now() : null, 'publication_at' => $publication, 'created_at' => now(), 'updated_at' => now(),
            ]);
            DB::table('newsletter_sources')->whereIn('id', array_column($plan['sources'], 'id'))->update(['used_at' => now(), 'updated_at' => now()]);
            $body = NewsletterPictures::assign($id, $fields['body_markdown']);
            if ($body !== $fields['body_markdown']) {
                $fields['body_markdown'] = $body;
                DB::table('newsletter_issues')->where('id', $id)->update(['body_markdown' => $body]);
            }
            $this->version($id, 1, $fields, null);

            return $id;
        }, 3);
    }

    /**
     * The article as an editor sees it. A published row stays live and unchanged while newer edits wait in its
     * latest version, so this lays those edits over the row. Other states keep their edits in the row itself.
     */
    public static function draft(object $issue): object
    {
        $draft = (object) [...(array) $issue, 'cover_progress' => $issue->cover_status, 'has_changes' => false];
        if ($issue->status !== 'published') {
            return $draft;
        }
        $payload = self::payload($issue);
        foreach (self::FIELDS as $field) {
            $draft->has_changes = $draft->has_changes || $payload[$field] !== $issue->$field;
            $draft->$field = $payload[$field];
        }
        if ($cover = $payload['cover'] ?? null) {
            $draft->cover_progress = $cover['status'];
            $draft->cover_error = $cover['error'] ?? null;
            if (in_array($cover['status'], ['ready', 'fallback'], true)) {
                $draft->has_changes = true;
                $draft->cover_status = $cover['status'];
                $draft->cover_path = $cover['path'] ?? $issue->cover_path;
            }
        }

        return $draft;
    }

    private static function payload(object $issue): array
    {
        $stored = DB::table('newsletter_issue_versions')->where('issue_id', $issue->id)->where('revision', $issue->revision)->value('payload');

        return [...array_intersect_key((array) $issue, array_flip(self::FIELDS)), ...($stored ? json_decode($stored, true, 512, JSON_THROW_ON_ERROR) : [])];
    }

    /** Returns false when someone else changed the issue first. */
    public function update(int $id, array $data, int $revision, int $actor): bool
    {
        return DB::transaction(function () use ($id, $data, $revision, $actor): bool {
            $issue = $this->lock($id, ['pending_review', 'published']);
            if ((int) $issue->revision !== $revision) {
                return false;
            }
            $live = $issue->status === 'published';
            $slug = Str::slug($data['slug']);
            if ($live && $slug !== $issue->slug) {
                throw ValidationException::withMessages(['slug' => 'The web address is fixed while the article is published.']);
            }
            if ($slug === '' || DB::table('newsletter_issues')->where('slug', $slug)->where('id', '!=', $id)->exists()) {
                throw ValidationException::withMessages(['slug' => 'This web address is empty or already used.']);
            }
            $fields = ['category' => $data['category'], 'title' => $data['title'], 'slug' => $slug, 'summary' => $data['summary'], 'meta_description' => $data['meta_description'],
                'takeaways' => json_encode(array_values($data['takeaways']), JSON_THROW_ON_ERROR), 'body_markdown' => NewsletterPictures::assign($id, $data['body_markdown'])];
            $before = self::payload($issue);
            foreach (['editorial_type', 'geography'] as $classification) {
                $fields[$classification] = array_key_exists($classification, $data) ? $data[$classification] : ($before[$classification] ?? null);
            }
            $fields['presentation'] = isset($data['layout']) ? NewsletterPresentation::choose($before['presentation'], $data['layout']) : $before['presentation'];
            $fields += self::lists(app(NewsletterSettings::class)->get(),
                $data['tags'] ?? (json_decode($before['tags'] ?? '[]', true) ?: []),
                $data['references'] ?? (json_decode($before['references'] ?? '[]', true) ?: []), $data['category']);
            if (array_intersect_key($before, $fields) == $fields) {
                return true;
            }
            // Readers keep the published text until this revision is approved.
            DB::table('newsletter_issues')->where('id', $id)->update([...($live ? [] : $fields), 'revision' => $revision + 1, 'updated_at' => now()]);
            $this->version($id, $revision + 1, [...array_intersect_key($before, ['cover' => 1]), ...$fields], $actor);

            return true;
        }, 3);
    }

    /**
     * Everything the server verifies before an article goes live. Blocking problems must be fixed;
     * warnings need an explicit, audited confirmation by the person who publishes.
     *
     * @return array{blocking: list<string>, warnings: list<string>}|null null when the revision is stale
     */
    public function inspect(int $id, int $revision, array $settings): ?array
    {
        $row = DB::table('newsletter_issues')->where('id', $id)->first();
        abort_unless($row, 404);
        abort_unless(in_array($row->status, ['pending_review', 'published'], true), 409, 'This issue changed state. Reload the page.');
        if ((int) $row->revision !== $revision) {
            return null;
        }
        $issue = self::draft($row);
        $blocking = $warnings = [];
        if (! config('newsletter.enabled')) {
            $blocking[] = NewsletterMessages::describe('NEWSLETTER_DISABLED');
        }
        if ($row->status === 'published' && ! $issue->has_changes) {
            $blocking[] = 'This revision is already live. Change and save the article to publish an update.';
        }
        if (mb_strlen($issue->title) > $settings['headline_max']) {
            $blocking[] = 'The headline is longer than '.$settings['headline_max'].' characters.';
        }
        $takeaways = json_decode($issue->takeaways, true) ?: [];
        if (count($takeaways) !== 3) {
            $blocking[] = 'Give exactly three takeaways.';
        }
        if ($excluded = NewsletterDedupe::excluded($issue->title.' '.$issue->summary.' '.implode(' ', $takeaways), $settings)) {
            $blocking[] = "The article touches an excluded subject: $excluded.";
        }
        if ($row->status === 'published' && in_array($issue->cover_progress, ['queued', 'running'], true)) {
            $blocking[] = 'The new hero visual is still being created.';
        }
        if ($row->status !== 'published' && in_array($issue->cover_status, ['failed', 'unknown'], true)) {
            $blocking[] = 'The hero visual is missing. Regenerate it or use the fallback cover first.';
        }
        // AI-authored issues in the required-visual mode may only be manually
        // released without a real body visual after an explicit editorial override.
        // Historical published articles and truly manual records are not rewritten.
        if ($row->status !== 'published' && $row->run_id !== null && $settings['visuals'] === 'always'
            && ! NewsletterCallout::hasRenderableVisual($issue->body_markdown)) {
            $warnings[] = 'No usable body visual is present. Add an appropriate visual or explicitly confirm this editorial exception.';
        }
        $pictures = NewsletterPictures::problems($issue);
        $blocking = [...$blocking, ...$pictures['blocking']];
        $warnings = [...$warnings, ...$pictures['warnings']];
        if ($issue->confidence < $settings['confidence']) {
            $warnings[] = "Confidence $issue->confidence% is below the $settings[confidence]% gate.";
        }
        if ($settings['verified_urls']) {
            $sources = $this->verify($row);
            if (! $sources && $row->kind === 'news') {
                $warnings[] = 'No live source supports this article.';
            }
            foreach ($sources as $source) {
                if (! $source['live']) {
                    $warnings[] = 'The source page at '.$source['publisher'].' could not be verified.';
                }
            }
        }

        return ['blocking' => $blocking, 'warnings' => $warnings];
    }

    /** Check each cited page and store the result with its time. A result from the last ten minutes is reused. */
    private function verify(object $issue): array
    {
        $sources = json_decode($issue->sources, true) ?: [];
        $checked = array_map(function (array $source): array {
            if (isset($source['live'], $source['checked_at']) && CarbonImmutable::parse($source['checked_at']) > now()->subMinutes(10)) {
                return $source;
            }

            return [...$source, 'live' => $this->http->live($source['url']), 'checked_at' => now('UTC')->toIso8601String()];
        }, $sources);
        if ($checked !== $sources) {
            DB::table('newsletter_issues')->where('id', $issue->id)->update(['sources' => json_encode($checked, JSON_THROW_ON_ERROR)]);
        }

        return $checked;
    }

    public function approve(int $id, int $revision, ?CarbonImmutable $when, array $settings, int $actor, bool $override = false): bool
    {
        // Page checks use the network, so they run before any row is locked.
        $result = $this->inspect($id, $revision, $settings);
        if ($result === null) {
            return false;
        }
        if ($result['blocking']) {
            throw ValidationException::withMessages(['publish' => implode(' ', $result['blocking'])]);
        }
        if ($result['warnings'] && ! $override) {
            throw ValidationException::withMessages(['override' => implode(' ', $result['warnings']).' Confirm that you reviewed this.']);
        }
        $note = $result['warnings'] ? ' after reviewing: '.implode(' ', $result['warnings']) : '';
        $republished = false;
        $approved = DB::transaction(function () use ($id, $revision, $when, $settings, $actor, $note, &$republished): bool {
            // Serialize approvals, so two of them cannot take the last place in the daily limit.
            DB::table('newsletter_settings')->where('id', 1)->lockForUpdate()->first();
            $issue = $this->lock($id, ['pending_review', 'published']);
            if ((int) $issue->revision !== $revision) {
                return false;
            }
            if ($issue->status === 'published') {
                $republished = true;
                $this->release($issue, $actor, $note);

                return true;
            }
            $moment = $when ?? CarbonImmutable::now();
            if (NewsletterSchedule::postsOn($settings, $moment, $id) >= $settings['max_posts_per_day']) {
                throw ValidationException::withMessages(['publication_at' => 'The daily post limit for that day is already used. Choose another day or raise the limit.']);
            }
            DB::table('newsletter_issues')->where('id', $id)->update(['status' => 'approved', 'publication_at' => $moment, 'reviewed_by' => $actor, 'reviewed_at' => now(), 'updated_at' => now()]);
            $this->access->audit($actor, 'newsletter.issue.approve', 'newsletter_issues', $id, ['status' => $issue->status], ['status' => 'approved', 'revision' => $revision, 'publication_at' => $moment->toIso8601String()], 'Newsletter issue approved'.$note);

            return true;
        }, 3);
        if ($approved && ! $republished && $when === null) {
            $this->publishDue($id);
        }

        return $approved;
    }

    /** Put the saved edits of a published article live. The publication date does not change. */
    private function release(object $issue, int $actor, string $note): void
    {
        if (! self::draft($issue)->has_changes) {
            throw ValidationException::withMessages(['publish' => 'This revision is already live.']);
        }
        $this->settle($issue, ['reviewed_by' => $actor, 'reviewed_at' => now()]);
        $this->access->audit($actor, 'newsletter.issue.republish', 'newsletter_issues', (int) $issue->id, ['title' => $issue->title], ['revision' => (int) $issue->revision], 'Published newsletter issue updated'.$note);
    }

    /** Move waiting edits, and a finished or running replacement image, from the version into the row. */
    private function settle(object $issue, array $extra): void
    {
        $payload = self::payload($issue);
        $cover = $payload['cover'] ?? null;
        $columns = match ($cover['status'] ?? null) {
            'ready' => ['cover_status' => 'ready', 'cover_path' => $cover['path'], 'cover_error' => null],
            'fallback' => ['cover_status' => 'fallback', 'cover_path' => null, 'cover_error' => null],
            'queued', 'running' => ['cover_status' => $cover['status'], 'cover_queued_at' => $cover['queued_at'], 'cover_error' => null],
            default => [],
        };
        unset($payload['cover']);
        $this->store($issue, $payload);
        DB::table('newsletter_issues')->where('id', $issue->id)->update([...array_intersect_key($payload, array_flip(self::FIELDS)), ...$columns, ...$extra, 'updated_at' => now()]);
    }

    /** The bundled cover for a style, or null when the file is not deployed. */
    public static function fallbackCover(string $style, bool $growth = false): ?string
    {
        // 'varied' has no bundled art of its own; resolve it to a concrete style's fallback image.
        if ($style === 'varied') {
            $style = NewsletterSettings::heroStyleFor($style);
        }
        $file = 'images/newsletter/'.$style.'.svg';
        if (is_file(public_path($file))) {
            return $file;
        }

        // The homepage keeps its original behavior, even when the new
        // illustrations are available. Newsroom/Studio opt in explicitly.
        if (! $growth || ! in_array($style, NewsletterSettings::HERO_STYLES, true)) {
            return null;
        }

        $file = 'images/growth/newsroom/'.$style.'.svg';

        return is_file(public_path($file)) ? $file : null;
    }

    /**
     * Change the state of the hero image. For a published article this happens in the waiting edits, so the live
     * image stays until the new one is approved. Returns false when the state moved on in the meantime.
     *
     * @param  list<string>|null  $from  allowed current states, or null for any state without running work
     * @param  array{status: string, path?: ?string, error?: ?string, queued_at?: ?string}  $to
     */
    public function cover(int $id, ?array $from, array $to): bool
    {
        return DB::transaction(function () use ($id, $from, $to): bool {
            $issue = DB::table('newsletter_issues')->where('id', $id)->lockForUpdate()->first();
            if (! $issue) {
                return false;
            }
            $payload = self::payload($issue);
            $live = $issue->status === 'published';
            $current = $live ? ($payload['cover']['status'] ?? 'unchanged') : $issue->cover_status;
            if ($from === null ? in_array($current, ['queued', 'running'], true) : ! in_array($current, $from, true)) {
                return false;
            }
            $bump = in_array($to['status'], ['ready', 'fallback'], true) && in_array($issue->status, ['pending_review', 'published'], true);
            if ($live) {
                $payload['cover'] = [...($payload['cover'] ?? []), ...$to];
            } else {
                $columns = [];
                foreach ($to as $key => $value) {
                    $columns['cover_'.$key] = $value;
                }
                DB::table('newsletter_issues')->where('id', $id)->update([...$columns, 'updated_at' => now()]);
            }
            // A different image is a different revision, so an approval always refers to the image that was shown.
            if ($bump) {
                $issue->revision++;
                DB::table('newsletter_issues')->where('id', $id)->update(['revision' => $issue->revision, 'updated_at' => now()]);
            }
            if ($bump || $live) {
                $this->store($issue, $payload);
            }

            return true;
        }, 3);
    }

    /** A failed image never removes the one already in use. */
    public function coverFailed(int $id, string $code, bool $fallback): void
    {
        $issue = DB::table('newsletter_issues')->where('id', $id)->first(['status', 'cover_path']);
        if ($issue) {
            $status = $issue->status === 'published' ? 'failed' : ($issue->cover_path ? 'ready' : ($fallback ? 'fallback' : 'failed'));
            $this->cover($id, ['queued', 'running'], ['status' => $status, 'error' => $code]);
        }
    }

    public function reject(int $id, string $reason, int $actor): void
    {
        DB::transaction(function () use ($id, $reason, $actor): void {
            $issue = $this->lock($id, ['pending_review']);
            DB::table('newsletter_issues')->where('id', $id)->update(['status' => 'rejected', 'reject_reason' => $reason, 'reviewed_by' => $actor, 'reviewed_at' => now(), 'updated_at' => now()]);
            $this->access->audit($actor, 'newsletter.issue.reject', 'newsletter_issues', $id, ['status' => $issue->status], ['status' => 'rejected'], 'Newsletter issue rejected');
        }, 3);
    }

    /** Take a scheduled or published issue back to review. The public page closes at once. */
    public function hold(int $id, int $actor): void
    {
        DB::transaction(function () use ($id, $actor): void {
            $issue = $this->lock($id, ['approved', 'published']);
            if ($issue->status === 'published') {
                $this->settle($issue, []);
            }
            DB::table('newsletter_issues')->where('id', $id)->update(['status' => 'pending_review', 'publication_at' => null, 'published_at' => null, 'updated_at' => now()]);
            $this->access->audit($actor, 'newsletter.issue.hold', 'newsletter_issues', $id, ['status' => $issue->status], ['status' => 'pending_review'], 'Newsletter issue returned to review');
        }, 3);
    }

    /** Release approved issues whose time has come. Safe to run repeatedly and from several processes. */
    public function publishDue(?int $only = null): int
    {
        if (! config('newsletter.enabled')) {
            return 0;
        }
        $settings = app(NewsletterSettings::class)->get();
        $published = 0;
        $ids = DB::table('newsletter_issues')->where('status', 'approved')->where('publication_at', '<=', now())->when($only, fn ($query) => $query->where('id', $only))->orderBy('publication_at')->limit(20)->pluck('id');
        foreach ($ids as $id) {
            $published += DB::transaction(function () use ($id, $settings): int {
                $issue = DB::table('newsletter_issues')->where('id', $id)->where('status', 'approved')->lockForUpdate()->first();
                if (! $issue) {
                    return 0;
                }
                $cover = [];
                if (in_array($issue->cover_status, ['queued', 'running'], true)) {
                    if (CarbonImmutable::parse($issue->cover_queued_at, 'UTC') > now()->subMinutes(self::COVER_WAIT_MINUTES)) {
                        return 0;
                    }
                    $cover = ['cover_status' => $issue->cover_path ? 'ready' : ($settings['cover_fallback'] ? 'fallback' : 'failed'), 'cover_error' => 'IMAGE_PROVIDER_STATUS_UNKNOWN'];
                }
                if (! $cover && NewsletterPictures::holds($issue, self::COVER_WAIT_MINUTES)) {
                    return 0;
                }
                if (in_array($cover['cover_status'] ?? $issue->cover_status, ['failed', 'unknown'], true)) {
                    DB::table('newsletter_issues')->where('id', $id)->update([...$cover, 'status' => 'pending_review', 'publication_at' => null, 'review_reasons' => json_encode([...(json_decode($issue->review_reasons ?? '[]', true) ?: []), 'The hero image could not be created.']), 'updated_at' => now()]);
                    DB::afterCommit(fn () => NewsletterNotifier::send('cover:'.$id, 'Newsletter issue needs review', 'The hero image could not be created and the fallback cover is off.', '/admin/newsletter/review?issue='.$id));

                    return 0;
                }
                DB::table('newsletter_issues')->where('id', $id)->update([...$cover, 'status' => 'published', 'published_at' => now(), 'updated_at' => now()]);
                DB::table('newsletter_runs')->where('id', $issue->run_id)->update(['outcome' => 'published', 'updated_at' => now()]);
                $this->access->audit($issue->reviewed_by, 'newsletter.issue.publish', 'newsletter_issues', (int) $id, ['status' => 'approved'], ['status' => 'published'], $issue->reviewed_by ? 'Approved newsletter issue published' : 'Scheduled newsletter issue published by automation');

                return 1;
            }, 3);
        }

        return $published;
    }

    private function lock(int $id, array $statuses): object
    {
        $issue = DB::table('newsletter_issues')->where('id', $id)->lockForUpdate()->first();
        abort_unless($issue, 404);
        abort_unless(in_array($issue->status, $statuses, true), 409, 'This issue changed state. Reload the page.');

        return $issue;
    }

    /** Write the content of the current revision, whether or not it has a version yet. */
    private function store(object $issue, array $payload): void
    {
        $key = ['issue_id' => $issue->id, 'revision' => $issue->revision];
        $json = json_encode($payload, JSON_THROW_ON_ERROR);
        if (! DB::table('newsletter_issue_versions')->where($key)->update(['payload' => $json])) {
            DB::table('newsletter_issue_versions')->insert([...$key, 'payload' => $json, 'created_at' => now()]);
        }
    }

    private function version(int $id, int $revision, array $fields, ?int $actor): void
    {
        DB::table('newsletter_issue_versions')->insert(['issue_id' => $id, 'revision' => $revision, 'payload' => json_encode($fields, JSON_THROW_ON_ERROR), 'actor_id' => $actor, 'created_at' => now()]);
    }

    private function slug(string $base): string
    {
        $base = trim(Str::limit($base, 170, ''), '-') ?: 'newsletter';
        $slug = $base;
        for ($n = 2; DB::table('newsletter_issues')->where('slug', $slug)->exists(); $n++) {
            $slug = $base.'-'.$n;
        }

        return $slug;
    }
}
