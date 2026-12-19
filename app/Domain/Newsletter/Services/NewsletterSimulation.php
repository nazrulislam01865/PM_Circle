<?php

namespace App\Domain\Newsletter\Services;

use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

/**
 * Dry run of a scheduled slot. Fixed sample headlines go through the same rules, settings and topic memory as a
 * real run. Nothing is fetched, generated, charged, published or remembered; token figures are estimates.
 */
final class NewsletterSimulation
{
    public const SCENARIOS = ['fresh', 'duplicate', 'empty', 'image_timeout'];

    /** Sample model score, compared with the configured gate. */
    private const CONFIDENCE = 91;

    private const FRESH = 'Simulated harbour authority completes signalling upgrade using staged acceptance testing';

    private const DUPLICATE = 'Simulated ferry operator replaces ticketing platform after phased supplier transition programme';

    private array $rows = [];

    private array $settings = [];

    private array $estimate = [];

    public function __construct(private readonly NewsletterSettings $store, private readonly NewsletterDedupe $dedupe, private readonly NewsletterPipeline $pipeline, private readonly NewsletterEstimate $figures) {}

    public function run(string $scenario, int $actor): array
    {
        $this->rows = [];
        $this->settings = $this->store->get();
        $this->estimate = $this->figures->get();
        $memory = $this->dedupe->memory($this->settings, 'auto');
        match ($scenario) {
            'duplicate' => $this->duplicate($memory), 'empty' => $this->fallback($memory, 0), 'image_timeout' => $this->imageTimeout($memory), default => $this->fresh($memory),
        };
        $rows = array_map(static fn (array $row, int $index): array => [...$row, 'label' => ($index + 1).'. '.$row['label']], $this->rows, array_keys($this->rows));
        $result = ['scenario' => $scenario, 'rows' => $rows, 'tokens' => array_sum(array_column($rows, 'tokens')), 'measured' => $this->estimate['measured']];
        DB::table('newsletter_runs')->insert([
            'uuid' => (string) Str::uuid(), 'kind' => 'simulation', 'status' => 'completed', 'outcome' => 'simulated', 'brief' => json_encode(['scenario' => $scenario], JSON_THROW_ON_ERROR),
            'stages' => json_encode(array_map(static fn ($row) => ['name' => $row['label'], 'detail' => $row['result'], 'tokens' => $row['tokens']], $rows), JSON_THROW_ON_ERROR),
            'settings_version' => $this->store->record()->version, 'created_by' => $actor, 'started_at' => now(), 'finished_at' => now(), 'created_at' => now(), 'updated_at' => now(),
        ]);

        return $result;
    }

    private function fresh(Collection $memory): void
    {
        $screen = $this->screen([self::FRESH], $memory);
        if (! $this->passes($screen, $memory)) {
            return;
        }
        $this->row('Stage 1 Cheap Scan: Fresh Verified Sources Found', 'success', $this->estimate['scan']);
        $this->row($this->settings['cooldown_days'].'-Day Cooldown & Soft Safety Check Passed', 'success', 0);
        $this->row('Stage 2 Single-Pass Editorial Write'.($this->settings['auto_seo'] ? ' + SEO JSON' : ''), 'success', $this->estimate['write']);
        $this->settings['hero'] ? $this->row('Generated 16:9 Editorial Hero Visual (No Text)', 'success') : $this->row('Hero Visual Is Off, No Image Requested', 'info');
        $this->gate();
    }

    private function duplicate(Collection $memory): void
    {
        // The sample was "published" a moment ago, only in this in-memory copy of the topic memory.
        $known = collect([(object) ['id' => 0, 'title' => self::DUPLICATE, 'entity_slug' => NewsletterDedupe::entity(self::DUPLICATE), 'category' => '', 'sources' => '[]']])->concat($memory);
        $repeat = Str::replaceLast('programme', 'plan', self::DUPLICATE);
        $score = NewsletterDedupe::nearest($repeat, $known)['score'];
        $screen = $this->screen([$repeat, self::FRESH], $known);
        // With the breaking exception on, a covered headline still costs a scan before it is turned down.
        $scanned = $this->settings['breaking'];
        $this->row("Stage 1 Scan: Duplicate Caught ($score% match, limit {$this->settings['similarity']}%)", 'warning', $scanned ? $this->estimate['scan'] : 0);
        $this->row('Duplicate Blocked, Not Published Again', 'success');
        if ($screen['candidates']->contains(fn ($row) => ! $row->covered)) {
            $this->row('Auto-Pivot to the Next Eligible Story: '.$this->pipeline->categories($this->settings)[0], 'info', $scanned ? 0 : $this->estimate['scan']);
            $this->row('Stage 2 Single-Pass Editorial Write Completed', 'success', $this->estimate['write']);
            $this->gate();

            return;
        }
        $this->fallback($memory, count($this->rows));
    }

    private function imageTimeout(Collection $memory): void
    {
        $screen = $this->screen([self::FRESH], $memory);
        if (! $this->passes($screen, $memory)) {
            return;
        }
        $this->row('Stage 1 Scan & '.$this->settings['cooldown_days'].'-Day Cooldown Passed', 'success', $this->estimate['scan']);
        $this->row('Soft Safety Filter Passed (No rigid crash)', 'success', 0);
        $this->row('Stage 2 Single-Pass Editorial Write Completed', 'success', $this->estimate['write']);
        if (! $this->settings['hero']) {
            $this->row('Hero Visual Is Off, Image API Not Called', 'info');
            $this->gate();

            return;
        }
        $cover = $this->settings['cover_fallback'] ? NewsletterReview::fallbackCover($this->settings['hero_style']) : null;
        if (! $cover) {
            $this->row('Image API Timeout → '.($this->settings['cover_fallback'] ? 'Fallback Cover File Is Missing' : 'Fallback Cover Is Switched Off'), 'warning', null, 'HELD');
            $this->row('Held in Review Queue & Admin Notified (simulated)', 'warning', null, 'HELD');

            return;
        }
        $this->row('Image API Timeout → Auto Fallback Cover Applied!', 'warning');
        $this->settings['confidence'] <= self::CONFIDENCE ? $this->row('Published Seamlessly With Clean Editorial Cover (simulated)', 'success') : $this->gate();
    }

    /** Step 3 policy, exactly as configured. */
    private function fallback(Collection $memory, int $done): void
    {
        if ($done === 0) {
            $empty = $this->screen([], $memory)['checked'];
            // With no headline to judge, a real run makes no scan call at all.
            $this->row("Stage 1 Scan: $empty fresh articles in {$this->settings['freshness_hours']}h window", 'warning', 0);
        }
        if ($this->settings['fallback'] !== 'evergreen') {
            $notify = $this->settings['fallback'] === 'notify';
            $this->row('Step 3 Fallback Triggered: '.($notify ? 'Notify Admin Only' : 'Skip Schedule & Log'), 'info');
            $this->row('No Article Written, Stage 2 Not Called', 'info', 0);
            if ($done < 2) {
                $this->row($notify ? 'Slot Held Empty' : 'Slot Skipped', 'info');
            }
            $this->row($notify ? 'Admin Alert Sent & Logged (simulated)' : 'Audit Entry Logged (simulated)', 'success');

            return;
        }
        $category = $this->pipeline->categories($this->settings)[0];
        $this->row('Zero-Failure Fallback Triggered: Evergreen Practical Guide', 'info');
        if ($done < 2) {
            $this->row('Soft Safety & Cooldown Verification Passed', 'success', 0);
        }
        $this->row("Stage 2 Write: Evergreen $category Guide Generated", 'success', $this->estimate['write']);
        if ($this->settings['confidence'] <= self::CONFIDENCE) {
            $this->row('Published Seamlessly (simulated)', 'success');
        } else {
            $this->gate();
        }
    }

    /** A custom exclusion or a similar recent issue can stop the sample; the run then shows that instead. */
    private function passes(array $screen, Collection $memory): bool
    {
        if ($screen['candidates']->isNotEmpty()) {
            return true;
        }
        $reason = ['excluded' => 'an excluded subject', 'repeated_topic' => 'a recent topic'][$screen['examples'][0]['reason'] ?? ''] ?? 'your rules';
        $this->row("Stage 1 Scan: Sample Headline Stopped by $reason", 'warning', 0);
        $this->fallback($memory, 1);

        return false;
    }

    private function gate(): void
    {
        $gate = $this->settings['confidence'];
        $gate <= self::CONFIDENCE
            ? $this->row('Confidence '.self::CONFIDENCE.'% ('.($gate < self::CONFIDENCE ? '>' : '≥').$gate.'% Gate) → Published & Logged (simulated)', 'success')
            : $this->row('Confidence '.self::CONFIDENCE.'% (<'.$gate.'% Gate) → Held in Review Queue (simulated)', 'warning', null, 'HELD');
    }

    private function screen(array $titles, Collection $memory): array
    {
        $rows = collect($titles)->map(static fn (string $title, int $index) => (object) ['id' => 0, 'title' => $title, 'snippet' => '', 'domain' => "simulation-$index.invalid", 'canonical_url' => "https://simulation-$index.invalid/", 'used_at' => null]);

        return NewsletterSources::screen($rows, $this->settings, $memory, []);
    }

    private function row(string $label, string $tone, ?int $tokens = null, string $result = 'OK'): void
    {
        $this->rows[] = ['label' => $label, 'tone' => $tone, 'tokens' => $tokens, 'result' => $result];
    }
}
