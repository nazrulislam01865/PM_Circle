<?php

namespace App\Domain\Newsletter\Services;

use App\Domain\AI\Services\AiAdminAccess;
use App\Domain\AI\Services\AiFeatureRouting;
use App\Domain\AI\Services\AiWorkspaceCredentials;
use App\Domain\AI\Services\EditorialImageConnection;
use App\Support\WorkerHeartbeat;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

/** Everything outside the four setup steps that a real run depends on, read from its actual state. */
final class NewsletterReadiness
{
    public const SCHEDULER = 'newsletter-scheduler';

    private const STAGES = [NewsletterAi::SCAN, NewsletterAi::WRITE];

    public function __construct(
        private readonly NewsletterAi $ai, private readonly AiFeatureRouting $routing,
        private readonly EditorialImageConnection $images, private readonly AiAdminAccess $access,
    ) {}

    /** @return array{ready: bool, enabled: bool, tested: bool, connection: array<string, mixed>, items: list<array{key: string, label: string, state: string, detail: string, href: ?string}>} */
    public function get(array $settings): array
    {
        $features = DB::table('ai_features')->whereIn('code', self::STAGES)->get(['code', 'model', 'enabled'])->keyBy('code');
        $enabled = $features->count() === 2 && $features->every(fn ($feature) => (bool) $feature->enabled);
        $problem = $this->ai->problem(false);
        $test = $this->lastCheck();
        $setup = '/admin/newsletter/ai-setup';
        $items = [
            $this->item('connection', 'AI connection', $problem ? 'blocked' : 'ok',
                $problem ? NewsletterMessages::describe($problem) : $features->pluck('model')->unique()->implode(' and ').' is selected, priced and has a credential.', $setup),
            $this->item('test', 'Connection test', $test['state'], $test['detail'], $setup),
            $this->item('enabled', 'Newsletter AI', $enabled ? 'ok' : 'blocked', $enabled ? 'Switched on for scanning and writing.' : 'Switched off. Test the connection, then switch it on.', $setup),
            $this->image($settings, $setup),
            $this->feeds(),
            $this->worker(),
        ];
        // Manual drafts need no schedule, but approved issues with a future date still do.
        if ($settings['mode'] === 'auto' || DB::table('newsletter_issues')->where('status', 'approved')->exists()) {
            $alive = WorkerHeartbeat::alive(self::SCHEDULER);
            $items[] = $this->item('scheduler', 'Scheduler', $alive ? 'ok' : 'blocked', $alive ? 'Checking for due issues every minute.' : 'Not running, so nothing is started or published on schedule. The server must run "php artisan schedule:run" every minute.');
        }

        return ['ready' => ! in_array('blocked', array_column($items, 'state'), true), 'enabled' => $enabled, 'tested' => $test['state'] === 'ok', 'connection' => $this->connectionStatus($test, $enabled), 'items' => $items];
    }

    /** The saved connection in the shape every AI settings page uses for its status badge and details. */
    public function connectionStatus(?array $test = null, ?bool $enabled = null): array
    {
        $test ??= $this->lastCheck();
        $enabled ??= DB::table('ai_features')->whereIn('code', self::STAGES)->where('enabled', true)->count() === 2;
        $model = DB::table('ai_features')->where('code', NewsletterAi::WRITE)->value('model');
        $provider = AiFeatureRouting::primaryProvider(NewsletterAi::WRITE, $model);
        $slot = AiFeatureRouting::slot(NewsletterAi::WRITE, $provider);

        return [
            'model' => $model, 'provider' => $provider, 'credential_name' => $this->routing->primaryName(NewsletterAi::WRITE, $slot),
            'configured' => filled($model) && $this->routing->configured(NewsletterAi::WRITE, $slot),
            'connected' => $test['state'] === 'ok', 'code' => $test['code'], 'checked_at' => $test['checked_at'],
            'message' => $test['detail'].($test['state'] === 'ok' && ! $enabled ? ' Newsletter AI is switched off.' : ''),
            ...app(AiWorkspaceCredentials::class)->healthFor($this->routing->primaryAccounting(NewsletterAi::WRITE, $slot), $slot),
        ];
    }

    /** One small, metered scan request with sample headlines. Nothing is stored as a run, source or issue. */
    public function test(): int
    {
        if ($problem = $this->ai->problem(false)) {
            throw ValidationException::withMessages(['connection' => NewsletterMessages::describe($problem)]);
        }

        return $this->ai->call(NewsletterAi::SCAN, [
            'candidates' => [['number' => 1, 'headline' => 'Sample headline used only to test this connection', 'snippet' => 'A project team completes a planned system upgrade.', 'publisher' => 'example.org', 'date' => now('UTC')->toDateString()]],
            'allowed_categories' => ['Connection test'], 'preferred_category' => 'Connection test', 'excluded_subjects' => [], 'recently_covered' => [], 'audiences' => [], 'regions' => [],
        ], null, false)['tokens'];
    }

    public function activate(bool $active, int $actor): void
    {
        if ($active) {
            if ($problem = $this->ai->problem(false)) {
                throw ValidationException::withMessages(['enabled' => NewsletterMessages::describe($problem)]);
            }
            if ($this->lastCheck()['state'] !== 'ok') {
                throw ValidationException::withMessages(['enabled' => 'Run a successful connection test before switching newsletter AI on.']);
            }
        }
        DB::transaction(function () use ($active, $actor): void {
            if ($active) {
                $route = $this->routing->route(NewsletterAi::WRITE);
                // The route writer keeps both stages on this connection.
                $this->routing->save(NewsletterAi::WRITE, ['primary_credential_id' => $route?->primary_credential_id, 'backup_credential_id' => $route?->backup_credential_id, 'backup_model' => $route?->backup_model,
                    'strategy' => $route?->strategy ?? 'primary_only', 'enabled' => true], $actor, $this->access);
            } else {
                // Switching off must work even when the saved connection is broken.
                DB::table('ai_features')->whereIn('code', self::STAGES)->update(['enabled' => false, 'updated_at' => now()]);
            }
            $this->access->audit($actor, $active ? 'newsletter.ai.enable' : 'newsletter.ai.disable', 'ai_features', 0, ['enabled' => ! $active], ['enabled' => $active], $active ? 'Newsletter AI switched on' : 'Newsletter AI switched off');
        }, 3);
    }

    /** @return array{state: string, code: string, checked_at: ?string, detail: string} the newest answer from the provider for exactly the model and credential that are selected now. */
    private function lastCheck(): array
    {
        if ($problem = $this->ai->problem(false)) {
            return ['state' => 'blocked', 'code' => ['NEWSLETTER_DISABLED' => 'FEATURE_DISABLED', 'MODEL_PRICE_NOT_CONFIGURED' => 'MODEL_PRICE_MISSING'][$problem] ?? $problem, 'checked_at' => null, 'detail' => NewsletterMessages::describe($problem)];
        }
        $checked = null;
        foreach (array_unique(array_map(fn (string $code): string => json_encode($this->connection($code), JSON_THROW_ON_ERROR), self::STAGES)) as $pair) {
            [$model, $credential] = json_decode($pair, true);
            $last = DB::table('ai_requests')->whereIn('feature_code', self::STAGES)->whereIn('subject_type', ['newsletter_test', 'newsletter_run'])->where('model', $model)->where('credential_ref', $credential)
                ->where('status', '!=', 'running')->orderByDesc('id')->first(['status', 'error_code', 'updated_at']);
            if (! $last) {
                return ['state' => 'blocked', 'code' => 'NOT_TESTED', 'checked_at' => null, 'detail' => "Not tested yet with $model."];
            }
            if ($last->status !== 'completed') {
                $code = $last->status === 'provider_status_unknown' ? 'PROVIDER_STATUS_UNKNOWN' : (string) $last->error_code;

                return ['state' => 'blocked', 'code' => $code, 'checked_at' => self::iso($last->updated_at), 'detail' => 'The last request failed. '.NewsletterMessages::describe($code)];
            }
            $checked = $last->updated_at;
        }

        return ['state' => 'ok', 'code' => 'OPERATION_VERIFIED', 'checked_at' => self::iso($checked), 'detail' => 'The provider last answered correctly on '.substr((string) $checked, 0, 16).' UTC.'];
    }

    private static function iso(?string $time): ?string
    {
        return $time ? Carbon::parse($time)->toIso8601String() : null;
    }

    /** @return array{0: string, 1: ?string} model and credential reference */
    private function connection(string $code): array
    {
        $model = (string) DB::table('ai_features')->where('code', $code)->value('model');

        return [$model, $this->routing->primaryAccounting($code, AiFeatureRouting::slot($code, AiFeatureRouting::primaryProvider($code, $model)))['ref'] ?? null];
    }

    private function image(array $settings, string $href): array
    {
        if (! $settings['hero']) {
            return $this->item('image', 'Hero image', 'ok', 'Switched off in step 4.');
        }
        $configuration = $this->images->ready() ? $this->images->configuration() : null;
        $size = $configuration ? EditorialImageConnection::widescreen($configuration['model'], $configuration['size']) : null;
        if ($size) {
            return $this->item('image', 'Hero image', 'ok', $configuration['model'].' at '.$size.'.', $href);
        }
        $reason = NewsletterMessages::describe($configuration ? 'IMAGE_RATIO_NOT_SUPPORTED' : 'IMAGE_PROVIDER_NOT_CONFIGURED');

        return $settings['cover_fallback'] ? $this->item('image', 'Hero image', 'warning', $reason.' The fallback cover is used instead.', $href) : $this->item('image', 'Hero image', 'blocked', $reason.' The fallback cover is also off.', $href);
    }

    private function feeds(): array
    {
        $feeds = DB::table('newsletter_feeds')->get(['last_error']);
        $failing = $feeds->whereNotNull('last_error')->count();
        $href = '/admin/newsletter/logs';

        return match (true) {
            $feeds->isEmpty() => $this->item('feeds', 'News sources', 'warning', 'No feed is approved, so articles are written as general guides without sources. Add feeds in History & sources.', $href),
            $failing === $feeds->count() => $this->item('feeds', 'News sources', 'warning', 'No approved feed could be read last time.', $href),
            default => $this->item('feeds', 'News sources', 'ok', $feeds->count().' approved '.($feeds->count() === 1 ? 'feed' : 'feeds').($failing ? ", $failing unavailable" : '').'.', $href),
        };
    }

    private function worker(): array
    {
        $queue = (string) config('pm-ai.editorial_queue');
        $alive = config('queue.connections.'.config('queue.default').'.driver') === 'sync' || WorkerHeartbeat::alive($queue);

        return $this->item('worker', 'Queue worker', $alive ? 'ok' : 'blocked', $alive ? "Processing the $queue queue." : "Not running, so drafts would wait. Start it with: php artisan queue:work --queue=$queue --tries=1 --timeout=175");
    }

    private function item(string $key, string $label, string $state, string $detail, ?string $href = null): array
    {
        return ['key' => $key, 'label' => $label, 'state' => $state, 'detail' => $detail, 'href' => $state === 'ok' ? null : $href];
    }
}
