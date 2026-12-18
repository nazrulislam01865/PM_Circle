<?php

namespace App\Http\Controllers\Admin\AI;

use App\Domain\AI\Services\AiAdminAccess;
use App\Domain\AI\Services\TrendAiConnection;
use Illuminate\Http\JsonResponse;
use Illuminate\Validation\Rule;
use App\Domain\Careers\Services\CareerTrendSettings;
use App\Http\Controllers\Controller;
use App\Http\Requests\Admin\UpdateCareerTrendSettingsRequest;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Inertia\Inertia;
use Inertia\Response;

final class CareerTrendSettingsController extends Controller
{
    public function index(Request $request, AiAdminAccess $access, CareerTrendSettings $settings, TrendAiConnection $connections): Response|RedirectResponse
    {
        $access->authorize($request->user(), 'ai.manage_editorial');
        $values = $settings->get();
        if ($request->query('section') === 'operations') {
            $view = $request->query('view');
            abort_unless(in_array($view, ['runs', 'calendar', 'accuracy', 'monitoring'], true), 404);

            return Inertia::render('admin/InsightsOperations', [
                'view' => $view,
                'timezone' => $values['timezone'],
                'runs' => $view === 'runs' ? $this->generationRuns() : [],
                'scheduled' => $view === 'calendar' ? DB::table('ai_editorial_drafts')
                    ->where('feature', 'trend_draft')->whereNotNull('publication_at')
                    ->whereIn('status', ['approved', 'scheduled'])->orderBy('publication_at')->limit(50)
                    ->get(['id', 'status', 'publication_at']) : [],
                'monitoring' => $view === 'monitoring' ? [
                    'researchConfigured' => \App\Domain\Careers\Services\CareerTrendResearch::configured(),
                    'automationEnabled' => (bool) $values['automation_enabled'],
                    'imageProviderStatus' => app(\App\Domain\AI\Services\EditorialImageConnection::class)->status(),
                    'coverEnabled' => (bool) $values['cover_enabled'],
                ] : null,
            ]);
        }
        if ($request->query('section') !== 'reports' && $request->query('tab') === 'schedule') {
            return to_route('admin.ai.career-trends.index', ['section' => 'reports', 'list' => 'review']);
        }
        if ($request->query('section') === 'reports') {
            $reviewId = $request->validate(['draft' => ['sometimes', 'integer', 'min:1']])['draft'] ?? null;
            return Inertia::render('admin/CareerTrendReports', [
                'reviewing' => $request->query('list') === 'review' || $reviewId !== null,
                'list' => $request->query('list') === 'failed' ? 'failed' : 'drafts',
                'reviewId' => $reviewId ? (int) $reviewId : null,
                'minimum' => (int) $values['minimum_sources'],
                'coverEnabled' => (bool) $values['cover_enabled'],
                'timezone' => $values['timezone'],
                'automaticResearch' => (bool)$values['automatic_research'],
                'researchConfigured' => \App\Domain\Careers\Services\CareerTrendResearch::configured(),
                'configuredTopics' => array_values($values['topics'] ?? []),
                'configuredArticleType' => (string) ($values['article_type'] ?? ''),
            ]);
        }

        return Inertia::render($request->query('tab') === 'history' ? 'admin/CareerTrendSettings' : 'admin/InsightsConfiguration', [
            'settings' => array_diff_key($values, ['language' => true, 'auto_publish_by' => true]),
            'researchConfigured' => \App\Domain\Careers\Services\CareerTrendResearch::configured(),
            'tab' => in_array($request->query('tab'), ['schedule', 'content', 'ai', 'history'], true) ? $request->query('tab') : 'content',
            'coverModel' => fn () => app(\App\Domain\AI\Services\EditorialImageConnection::class)->model(),
            'coverConnection' => fn () => app(\App\Domain\AI\Services\EditorialImageConnection::class)->status(),
            'options' => fn () => $this->options(),
            'connections' => fn () => $this->connections($connections),
            'workspace' => fn () => $this->workspace(),
            'editorialRoleOptions' => fn () => \App\Models\AdminRole::query()->orderBy('name')->get(['id', 'name'])->map(fn ($role) => ['id' => $role->id, 'name' => $role->name])->all(),
            'insightMasterData' => fn () => \App\Support\Admin\HomepageMasterData::options(false, array_merge(['insight_topic', 'insight_article_type', 'insight_family', 'editorial_image_ratio'], array_keys(\App\Support\Admin\HomepageMasterData::INSIGHT_CONFIGURATION_GROUPS))),
        ]);
    }

    private function generationRuns(): array
    {
        $requests = DB::table('ai_requests as r')
            ->leftJoin('ai_editorial_drafts as d', function ($join) {
                $join->on('d.request_id', '=', 'r.id')->where('d.feature', '=', 'trend_draft');
            })
            ->where('r.feature_code', 'trend_draft')->orderByDesc('r.created_at')->limit(50)
            ->get(['r.id', 'r.status', 'r.cost_usd', 'r.created_at', 'r.error_code', 'd.id as draft_id'])
            ->map(fn ($row) => [
                'key' => 'request-'.$row->id, 'id' => $row->id, 'draft_id' => $row->draft_id,
                'status' => $row->status, 'cost_usd' => $row->cost_usd,
                'created_at' => \Illuminate\Support\Carbon::parse($row->created_at)->toIso8601String(),
                'error_code' => $row->error_code,
            ]);

        // Research happens before an AI request exists. Keep its failed and pending drafts visible.
        $research = DB::table('ai_editorial_drafts')->where('feature', 'trend_draft')
            ->whereNull('request_id')->whereIn('status', ['research_queued', 'researching', 'queued', 'failed', 'cancelled', 'pending_review'])
            ->orderByDesc('created_at')->limit(50)
            ->get(['id', 'status', 'created_at', 'trend_research_error'])
            ->map(fn ($row) => [
                'key' => 'draft-'.$row->id, 'id' => null, 'draft_id' => $row->id,
                'status' => $row->status === 'pending_review' && $row->trend_research_error ? 'failed' : $row->status,
                'cost_usd' => null,
                'created_at' => \Illuminate\Support\Carbon::parse($row->created_at)->toIso8601String(),
                'error_code' => $row->trend_research_error,
            ]);

        return $requests->concat($research)->sortByDesc('created_at')->take(50)->values()->all();
    }

    public function dashboard(Request $request, AiAdminAccess $access, CareerTrendSettings $settings): Response
    {
        $access->authorize($request->user(), 'ai.manage_editorial');

        $review = DB::table('ai_editorial_drafts as d')
            ->leftJoin('ai_requests as r', 'r.id', '=', 'd.request_id')
            ->where('d.feature', 'trend_draft')
            ->whereIn('d.status', ['pending_review', 'approved', 'scheduled'])
            ->where(function ($query) {
                $query->whereIn('d.status', ['approved', 'scheduled'])
                    ->orWhere(function ($pending) {
                        $pending->where('d.status', 'pending_review')
                            ->where(function ($healthy) {
                                $healthy->whereNotNull('d.request_id')->where('r.status', '!=', 'failed')
                                    ->orWhere(function ($withoutRequest) {
                                        $withoutRequest->whereNull('d.request_id')->whereNull('d.trend_research_error');
                                    });
                            });
                    });
            })
            ->orderByDesc('d.updated_at')
            ->limit(5)
            ->get(['d.id', 'd.status', 'd.updated_at', 'r.status as request_status']);

        $published = DB::table('trend_articles')->where('status', 'published');
        $drafts = DB::table('ai_editorial_drafts')->where('feature', 'trend_draft');

        return Inertia::render('admin/InsightsDashboard', [
            'metrics' => [
                'review' => DB::table('ai_editorial_drafts as d')
                    ->leftJoin('ai_requests as r', 'r.id', '=', 'd.request_id')
                    ->where('d.feature', 'trend_draft')
                    ->where(function ($query) {
                        $query->whereIn('d.status', ['approved', 'scheduled'])
                            ->orWhere(function ($pending) {
                                $pending->where('d.status', 'pending_review')
                                    ->where(function ($healthy) {
                                        $healthy->whereNotNull('d.request_id')->where('r.status', '!=', 'failed')
                                            ->orWhere(function ($withoutRequest) {
                                                $withoutRequest->whereNull('d.request_id')->whereNull('d.trend_research_error');
                                            });
                                    });
                            });
                    })->count(),
                'published' => (clone $published)->count(),
                'revisions' => (clone $drafts)->whereIn('status', ['failed', 'cancelled'])->count(),
                'runs' => DB::table('ai_requests')->where('feature_code', 'trend_draft')->count(),
            ],
            'reviewQueue' => $review->map(fn (object $row): array => [
                'id' => (int) $row->id,
                'status' => (string) $row->status,
                'updatedAt' => $row->updated_at ? \Illuminate\Support\Carbon::parse($row->updated_at)->toIso8601String() : null,
                'requestStatus' => $row->request_status,
            ])->values()->all(),
            'recentArticles' => DB::table('trend_articles')
                ->where('status', '!=', 'deleted')
                ->orderByDesc('updated_at')
                ->limit(5)
                ->get(['id', 'slug', 'title', 'category', 'status', 'updated_at'])
                ->map(fn (object $row): array => [
                    'id' => (int) $row->id,
                    'slug' => $row->slug,
                    'title' => $row->title,
                    'category' => $row->category,
                    'status' => $row->status,
                    'updatedAt' => $row->updated_at ? \Illuminate\Support\Carbon::parse($row->updated_at)->toIso8601String() : null,
                ])->values()->all(),
        ]);
    }

    public function create(Request $request, AiAdminAccess $access, CareerTrendSettings $settings): Response
    {
        $access->authorize($request->user(), 'ai.manage_editorial');
        $values = $settings->get();

        return Inertia::render('admin/InsightsCreate', [
            'topics' => \App\Support\Admin\HomepageMasterData::options(false, ['insight_topic'])['insight_topic'] ?? [],
            'articleTypes' => \App\Support\Admin\HomepageMasterData::options(false, ['insight_article_type'])['insight_article_type'] ?? [],
            'families' => \App\Support\Admin\HomepageMasterData::options(false, ['insight_family'])['insight_family'] ?? [],
            'researchConfigured' => \App\Domain\Careers\Services\CareerTrendResearch::configured(),
        ]);
    }

    private function options(): array
    {
        $options = [];
        foreach (CareerTrendSettings::OPTIONS as $field => $choices) {
            foreach ($choices as $value => $label) {
                $options[$field][] = ['value' => (string) $value, 'label' => $label];
            }
        }

        return $options;
    }

    private function workspace(): array
    {
        $providers = DB::table('ai_workspace_providers')
            ->where('status', 'Active')
            ->get(['id', 'name', 'adapter'])
            ->map(fn (object $r) => ['id' => (int) $r->id, 'name' => $r->name, 'adapter' => $r->adapter])
            ->values()->all();

        $models = DB::table('ai_workspace_models')
            ->where('enabled', true)
            ->get(['id', 'code', 'name', 'provider_adapter'])
            ->map(fn (object $r) => ['id' => (int) $r->id, 'code' => $r->code, 'name' => $r->name, 'adapter' => $r->provider_adapter])
            ->values()->all();

        $credentials = DB::table('ai_workspace_credentials')
            ->where('enabled', true)
            ->get(['id', 'name', 'suffix', 'provider_id'])
            ->map(fn (object $r) => ['id' => (int) $r->id, 'name' => $r->name, 'suffix' => $r->suffix, 'providerId' => (int) $r->provider_id])
            ->values()->all();

        $route = DB::table('ai_workspace_feature_routes')
            ->where('feature_code', 'trend_draft')
            ->first(['primary_credential_id', 'primary_model', 'strategy']);

        return [
            'providers' => $providers,
            'models' => $models,
            'credentials' => $credentials,
            'route' => $route ? [
                'credentialId' => $route->primary_credential_id ? (int) $route->primary_credential_id : null,
                'model' => $route->primary_model,
                'strategy' => $route->strategy,
            ] : null,
        ];
    }

    private function connections(TrendAiConnection $connections): array
    {
        $feature = DB::table('ai_features')->where('code', 'trend_draft')->first(['model', 'enabled']);
        $featureModel = $feature?->model;
        $statuses = [];
        foreach (TrendAiConnection::providers() as $provider => $label) {
            $statuses[$provider] = [...$connections->status($provider, $connections->model($provider, $featureModel), (bool) ($feature?->enabled ?? false)), 'label' => $label];
        }
        return $statuses;
    }

    public function testConnection(Request $request, AiAdminAccess $access, TrendAiConnection $connections): JsonResponse
    {
        $access->authorize($request->user(), 'ai.manage_editorial');
        $data = $request->validate(['provider' => ['required', Rule::in(array_keys(TrendAiConnection::providers()))]]);
        $model = $connections->model($data['provider'], DB::table('ai_features')->where('code', 'trend_draft')->value('model'));
        $result = $connections->queueTest($data['provider'], $model, $request->user()->id);
        $access->audit($request->user()->id, 'career_trends.connection.test', 'career_trend_settings', 1, null,
            ['provider' => $data['provider'], 'code' => $result['code']], 'Administrator tested Career Trends API connection');

        return response()->json([...$result, 'label' => TrendAiConnection::providers()[$data['provider']]]);
    }

    public function connectionTestStatus(Request $request, string $uuid, AiAdminAccess $access, TrendAiConnection $connections): JsonResponse
    {
        $access->authorize($request->user(), 'ai.manage_editorial');
        $result = $connections->testStatus($uuid, $request->user()->id);

        return response()->json([...$result, 'label' => TrendAiConnection::providers()[$result['provider']]]);
    }

    public function update(UpdateCareerTrendSettingsRequest $request, AiAdminAccess $access): RedirectResponse
    {
        $values = $request->validated();
        DB::transaction(function () use ($request, $access, $values): void {
            $before = DB::table('career_trend_settings')->where('id', 1)->lockForUpdate()->first();
            abort_unless($before, 503, 'Career Trends settings have not been initialized.');
            $old = json_decode($before->settings, true, 512, JSON_THROW_ON_ERROR);
            $section = $values['settings_section'] ?? null;
            unset($values['settings_section']);
            $prototypeState = null;
            if (isset($values['insights_state'])) {
                $prototypeState = json_decode((string) $values['insights_state'], true, 512, JSON_THROW_ON_ERROR);
                unset($values['insights_state']);
            }
            if ($section) {
                $fields = CareerTrendSettings::sectionFields($section);
                $values = array_intersect_key($values, array_flip($fields));
                if ($section === 'ai') $values['prototype_template'] = true;
            }
            if (isset($values['generation_mode'])) {
                $values['custom_schedule'] = true;
                sort($values['publish_times'], SORT_STRING);
                sort($values['publish_days'], SORT_NUMERIC);
                $values['publish_time'] = $values['publish_times'][0];
                $values['publish_day'] = $values['publish_days'][0];
                $values['articles_per_day'] = (string) count($values['publish_times']);
            }
            $values = CareerTrendSettings::current(array_replace(CareerTrendSettings::current($old), $values));
            if (is_array($prototypeState)) {
                $values['insights_state'] = json_encode($prototypeState, JSON_THROW_ON_ERROR);
            }
            $values['cover_enabled'] = (bool) $values['cover_enabled'];
            $values['evergreen_override'] = (bool) $values['evergreen_override'];
            // Explicit opt-in is tied to the authorized administrator; never accept the ID from the client.
            if ($values['publishing_mode'] === 'automatic') {
                if (empty($values['quality_enabled'])) throw \Illuminate\Validation\ValidationException::withMessages(['publishing_mode' => 'Enable quality checks before allowing automatic publication.']);
                $values['auto_publish_by'] = $request->user()->id;
            } else unset($values['auto_publish_by']);
            foreach (['automatic_research','research_retry','quality_enabled','unique_titles'] as $flag) $values[$flag] = (bool)$values[$flag];
            foreach (['preferred_domains'] as $field) {
                $raw = preg_split('/[,\s]+/', trim((string)$values[$field]), -1, PREG_SPLIT_NO_EMPTY) ?: [];
                $domains = \App\Domain\Careers\Services\CareerTrendResearch::domains($values[$field]);
                // Publisher suggestions are optional research leads, not a search allowlist.
                // The request's text-size safeguard is sufficient; do not impose a count cap.
                if (count(array_unique(array_map('strtolower', $raw))) !== count($domains)) {
                    throw \Illuminate\Validation\ValidationException::withMessages([$field => 'Enter valid publisher domains without URLs (for example, pmi.org).']);
                }
                // Keep normalization inside the existing 10,000-character input boundary.
                $normalized = implode(', ', $domains);
                $values[$field] = strlen($normalized) <= 10000 ? $normalized : implode("\n", $domains);
            }
            $urls = \App\Domain\Careers\Services\InsightFeedIngestion::urls($values);
            if (count($urls) > 8 || ($values['rss_enabled'] && ! array_filter($urls, fn ($url) => \App\Domain\Careers\Services\InsightFeedIngestion::allowedUrl($url, $values))) || array_filter($urls, fn ($url) => \App\Domain\Careers\Services\CareerTrendResearch::canonicalUrl($url) === null)) {
                throw \Illuminate\Validation\ValidationException::withMessages(['rss_urls' => 'Enter up to eight public HTTPS feed URLs; RSS requires at least one feed.']);
            }
            $values['rss_urls'] = implode("\n", $urls);
            unset($values['research_tool_price_usd'], $values['research_reserve_usd']); // Legacy per-feature pricing is no longer used.
            foreach (['research_max_tool_calls','research_daily_limit'] as $field) $values[$field] = (string) ($values[$field] ?? '');
            if ((int)$values['minimum_sources'] > (int)$values['max_sources']) throw \Illuminate\Validation\ValidationException::withMessages(['max_sources'=>'Maximum sources must be at least the minimum sources.']);
            if ($values['beginner'] + $values['intermediate'] + $values['advanced'] !== 100) throw \Illuminate\Validation\ValidationException::withMessages(['beginner'=>'The difficulty mix must total 100%.']);
            if (! \App\Domain\Careers\Services\CareerTrendTopicRotation::pool($values)) throw \Illuminate\Validation\ValidationException::withMessages(['topics'=>'Add at least one topic or keyword that is not excluded.']);
            $values['cover_prompt'] = trim((string) $values['cover_prompt']);
            $values['excluded_topics'] = implode(', ', \App\Domain\DailyChallenge\Services\WorkspaceRules::list((string) ($values['excluded_topics'] ?? ''), '/[,\r\n]+/'));
            $values['keywords'] = implode(', ', \App\Domain\DailyChallenge\Services\WorkspaceRules::list((string) ($values['keywords'] ?? ''), '/[,\r\n]+/'));
            if (($old['ai_provider'] ?? 'openai') !== ($values['ai_provider'] ?? 'openai') && DB::table('ai_workspace_feature_routes')->where('feature_code', 'trend_draft')->whereNotNull('primary_credential_id')->exists()) {
                throw \Illuminate\Validation\ValidationException::withMessages(['ai_provider' => 'Reset the explicit primary credential in AI Workspace before switching provider.']);
            }
            DB::table('career_trend_settings')->where('id', 1)->update([
                'settings' => json_encode($values, JSON_THROW_ON_ERROR), 'updated_at' => now(),
            ]);
            $access->audit($request->user()->id, 'career_trends.settings.update', 'career_trend_settings', 1,
                json_decode($before->settings, true, 512, JSON_THROW_ON_ERROR), $values,
                'Administrator updated Career Trends settings');
        });

        return back();
    }
}
