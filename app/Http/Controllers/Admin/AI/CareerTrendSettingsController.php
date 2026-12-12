<?php

namespace App\Http\Controllers\Admin\AI;

use App\Domain\AI\Services\AiAdminAccess;
use App\Domain\AI\Services\TrendAiConnection;
use App\Support\Admin\HomepageMasterData;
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
    public function index(Request $request, AiAdminAccess $access, CareerTrendSettings $settings, TrendAiConnection $connections): Response
    {
        $access->authorize($request->user(), 'ai.manage_editorial');
        $values = $settings->get();
        if ($request->query('section') === 'reports') {
            return Inertia::render('admin/CareerTrendReports', [
                'list' => $request->query('list') === 'failed' ? 'failed' : 'drafts',
                'minimum' => (int) $values['minimum_sources'],
                'coverEnabled' => (bool) $values['cover_enabled'],
                'timezone' => $values['timezone'],
                'automaticResearch' => (bool)$values['automatic_research'],
                'researchConfigured' => \App\Domain\Careers\Services\CareerTrendResearch::configured(),
            ]);
        }

        return Inertia::render('admin/CareerTrendSettings', [
            'settings' => array_diff_key($values, ['language' => true, 'auto_publish_by' => true]),
            'researchConfigured' => \App\Domain\Careers\Services\CareerTrendResearch::configured(),
            'tab' => in_array($request->query('tab'), ['schedule', 'content', 'ai', 'history'], true) ? $request->query('tab') : 'schedule',
            'coverModel' => fn () => app(\App\Domain\AI\Services\EditorialImageConnection::class)->model(),
            'coverConnection' => fn () => app(\App\Domain\AI\Services\EditorialImageConnection::class)->status(),
            'options' => fn () => $this->options(),
            'connections' => fn () => $this->connections($connections),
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

        $groups = ['topics' => 'career_trend_topic', 'target_levels' => 'career_trend_target_level'];
        $master = HomepageMasterData::options(categories: array_values($groups));
        foreach ($groups as $field => $category) {
            $options[$field] = array_map(fn (array $row) => ['value' => $row['value'], 'label' => $row['label']], $master[$category] ?? []);
        }
        return $options;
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
            $values = CareerTrendSettings::normalize(array_replace($old, $values));
            $values['cover_enabled'] = (bool) $values['cover_enabled'];
            $values['evergreen_override'] = (bool) $values['evergreen_override'];
            // Explicit opt-in is tied to the authorized administrator; never accept the ID from the client.
            if ($values['publishing_mode'] === 'automatic') {
                if (empty($values['quality_enabled'])) throw \Illuminate\Validation\ValidationException::withMessages(['publishing_mode' => 'Enable quality checks before allowing automatic publication.']);
                $values['auto_publish_by'] = $request->user()->id;
            } else unset($values['auto_publish_by']);
            foreach (['automatic_research','research_retry','quality_enabled','unique_titles'] as $flag) $values[$flag] = (bool)$values[$flag];
            foreach (['preferred_domains','excluded_domains'] as $field) {
                $raw = preg_split('/[,\s]+/', trim((string)$values[$field]), -1, PREG_SPLIT_NO_EMPTY) ?: [];
                $domains = \App\Domain\Careers\Services\CareerTrendResearch::domains($values[$field]);
                if (count(array_unique(array_map('strtolower',$raw))) !== count($domains) || count($domains)>16) throw \Illuminate\Validation\ValidationException::withMessages([$field=>'Enter up to 16 valid publisher domains without URLs.']);
                $values[$field] = implode(', ', $domains);
            }
            unset($values['research_tool_price_usd'], $values['research_reserve_usd']); // Legacy per-feature pricing is no longer used.
            foreach (['research_max_tool_calls','research_daily_limit'] as $field) $values[$field] = (string) ($values[$field] ?? '');
            if ((int)$values['minimum_sources'] > (int)$values['max_sources']) throw \Illuminate\Validation\ValidationException::withMessages(['max_sources'=>'Maximum sources must be at least the minimum sources.']);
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
