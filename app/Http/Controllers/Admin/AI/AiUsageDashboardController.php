<?php

namespace App\Http\Controllers\Admin\AI;

use App\Domain\AI\Services\AiAdminAccess;
use App\Domain\AI\Services\AiAllowancePolicy;
use App\Domain\AI\Services\AiMemberConcurrency;
use App\Domain\AI\Services\AiFeatureCatalog;
use App\Domain\AI\Services\AiFeatureRouting;
use App\Domain\AI\Services\AiExecutionRetry;
use App\Domain\AI\Services\AiReferenceCache;
use App\Domain\AI\Services\AiProviderUsageReport;
use App\Domain\AI\Services\LessonAiContext;
use App\Domain\Billing\Queries\CurrentMemberPlan;
use App\Http\Controllers\Controller;
use App\Models\User;
use App\Support\Admin\StaffAccess;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;
use Inertia\Inertia;
use Inertia\Response;

/** Read-only, bounded admin views. All mutations reuse the audited AI endpoints. */
final class AiUsageDashboardController extends Controller
{
    public function index(Request $request, AiAdminAccess $access): Response
    {
        $access->authorize($request->user(), 'ai.view_reports');
        $canQuotas = $access->allows($request->user(), 'ai.manage_quotas');
        $canCredits = $access->allows($request->user(), 'ai.manage_credits');
        $planPeriods = $canQuotas && StaffAccess::allows($request->user(), 'ai_usage.manage');
        $memberPeriods = $canQuotas && StaffAccess::allows($request->user(), 'ai_usage.assign');
        $memberCredits = $canCredits && StaffAccess::allows($request->user(), 'ai_credits.view')
            && StaffAccess::allows($request->user(), 'ai_credits.assign');

        $since = now()->subDays(30);
        $totals = DB::table('ai_requests')->where('created_at', '>=', $since)
            ->selectRaw('COUNT(*) as total_requests')
            ->selectRaw('COALESCE(SUM(CASE WHEN execution_attempts > 1 THEN execution_attempts - 1 ELSE 0 END), 0) as execution_retries')
            ->selectRaw("SUM(CASE WHEN status = 'provider_status_unknown' THEN 1 ELSE 0 END) as unknown_requests")
            ->selectRaw('COALESCE(SUM(input_tokens), 0) as input_tokens')
            ->selectRaw('COALESCE(SUM(output_tokens), 0) as output_tokens')
            ->selectRaw('COALESCE(SUM(final_charge), 0) as member_credits')
            ->selectRaw('COALESCE(SUM(cost_usd), 0) as cost_usd')
            ->first();
        $byFeature = DB::table('ai_requests')->where('created_at', '>=', $since)
            ->select('feature_code', 'status')->selectRaw('COUNT(*) as total')
            ->selectRaw('COALESCE(SUM(input_tokens + output_tokens), 0) as tokens')
            ->selectRaw('COALESCE(SUM(cost_usd), 0) as cost_usd')
            ->groupBy('feature_code', 'status')->orderBy('feature_code')->get();

        $overrides = $memberPeriods ? DB::table('ai_chat_user_overrides as o')
            ->join('users as u', 'u.id', '=', 'o.user_id')
            ->select('o.*', 'u.name as member_name', 'u.email as member_email')
            ->when(! StaffAccess::unrestricted($request->user()), fn ($q) => $q->where('u.is_admin', false))
            ->whereIn('o.feature_scope', [AiMemberConcurrency::SCOPE, ...AiMemberConcurrency::LEGACY_SCOPES])
            ->whereNotNull('o.max_concurrent')->where('o.status', 'active')
            ->where(fn ($query) => $query->whereNull('o.ends_at_utc')->orWhere('o.ends_at_utc', '>', now()))
            ->orderByDesc('o.id')->limit(40)->get() : [];
        $allowances = collect();
        $allowanceSettings = null;
        if ($canCredits) {
            $futureAllowances = DB::table('ai_plan_allowances')
                ->where('active_from_utc', '>', now())->select('*')
                ->selectRaw('ROW_NUMBER() OVER (PARTITION BY plan_code ORDER BY active_from_utc ASC, version ASC) AS position');
            $current = AiAllowancePolicy::current();
            $allowanceSettings = [
                'revision' => AiAllowancePolicy::revision($current),
                'amounts' => AiAllowancePolicy::amounts($current),
                'allocation' => AiAllowancePolicy::allocationOptions($current),
            ];
            $allowances = $current->values()
                ->concat(DB::query()->fromSub($futureAllowances, 'a')->where('position', 1)->get());
        }
        $report = $request->query('report');
        $report = $request->query('tab') === 'reports' && in_array($report, ['audit', 'consistency'], true) ? $report : 'usage';
        $audit = $report === 'audit' && $request->query('tab') === 'reports' ? DB::table('ai_audit_events as e')
            ->leftJoin('users as u', 'u.id', '=', 'e.actor_id')
            ->select('e.id', 'e.action', 'e.subject_type', 'e.subject_id', 'e.reason',
                'e.created_at', 'u.name as actor_name')
            ->orderByDesc('e.id')->paginate(15, ['*'], 'audit_page')->appends(['tab' => 'reports', 'report' => 'audit']) : null;

        return Inertia::render('admin/AiUsageManagement', [
            'capabilities' => ['quotas' => $canQuotas, 'credits' => $canCredits,
                'plan_periods' => $planPeriods, 'member_periods' => $memberPeriods,
                'member_credits' => $memberCredits],
            'configuration' => [
                'enabled' => (bool) config('pm-ai.enabled'),
                'subscription_grants_enabled' => (bool) config('pm-ai.subscription_grants_enabled'),
                'complimentary_grants_enabled' => (bool) config('pm-ai.enabled') && (bool) config('pm-ai.allow_demo_credit_grants')
                    && \App\Domain\Billing\Actions\SetTemporaryMembership::honoursExistingGrants(),
                'purchases_enabled' => (bool) config('pm-ai.purchases_enabled'),
                'shared_assistant_allowance' => (bool) config('pm-ai.shared_assistant_allowance', true),
                'execution' => [
                    'reference_cache' => AiReferenceCache::enabled(),
                    'max_additional_attempts' => AiExecutionRetry::MAX_ATTEMPTS - 1,
                    'initial_retry_seconds' => AiExecutionRetry::delay(1, 0, 0),
                    'provider_concurrency' => (int) config('pm-ai.provider_max_concurrent'),
                ],
                'hard_limits' => [
                    'concurrent' => config('pm-ai.hard_chat_concurrent'),
                ],
            ],
            'totals' => $totals,
            'providerUsage' => fn () => app(AiProviderUsageReport::class)->since($since),
            'byFeature' => $byFeature,
            'concurrencySettings' => $canQuotas ? AiMemberConcurrency::settings() : null,
            'overrides' => $overrides,
            'allowances' => $allowances,
            'allowanceSettings' => $allowanceSettings,
            'audit' => $audit,
            'initialTab' => in_array($request->query('tab'), ['overview', 'plans', 'members', 'reports', 'pricing', 'requests'], true) ? $request->query('tab') : null,
            'initialReport' => $report,
            'featureLimits' => $canQuotas ? $this->featureLimits() : [],
            'initialFeature' => $canQuotas && in_array($request->query('feature'), [...array_keys(AiFeatureCatalog::FEATURES), 'resume_extract'], true) ? $request->query('feature') : null,
        ]);
    }

    private function featureLimits(): array
    {
        $routes = DB::table('ai_workspace_feature_routes')->whereIn('feature_code', AiFeatureRouting::codes())->get()->keyBy('feature_code');
        $rows = DB::table('ai_features')->whereIn('code', array_keys(AiFeatureCatalog::FEATURES))->when(! config('insights.enabled'), fn ($query) => $query->where('code', '!=', 'trend_draft'))->orderBy('code')->get(['code', 'credit_tariff', 'daily_limit', 'max_output_tokens', 'lesson_context_bytes', 'lesson_history_messages']);
        $limits = $rows->map(function ($row) use ($routes) {
            $lessonLimits = $row->code === AiFeatureCatalog::LESSON_ASSISTANT ? LessonAiContext::limits($row) : null;

            return [
                'code' => $row->code,
                ...($lessonLimits === null ? [] : [
                    'output_token_limit' => (int) $row->max_output_tokens,
                    'lesson_context_bytes' => $lessonLimits['bytes'],
                    'lesson_history_messages' => $lessonLimits['history'],
                ]),
                'credits' => (int) $row->credit_tariff,
                'daily_limit' => AiFeatureCatalog::usesSharedCredits($row->code) || $row->daily_limit === null ? null : (int) $row->daily_limit,
                'daily_usd' => AiFeatureCatalog::usesSharedCredits($row->code) ? null : $routes->get($row->code)?->daily_usd,
                'shared_credit_wallet' => AiFeatureCatalog::usesSharedCredits($row->code),
                'requires_positive_credits' => AiFeatureCatalog::requiresPositiveCredits($row->code),
                'editable_member_limits' => ! in_array($row->code, ['daily_challenge_review', 'scenario_generate', 'trend_draft'], true),
            ];
        })->all();
        $limits[] = ['code' => 'resume_extract', 'credits' => app(\App\Domain\AI\Services\ResumeExtractionSettings::class)->creditRate(), 'daily_limit' => (int) ($routes->get('resume_extract')?->request_daily_limit ?? config('pm-ai.resume_extract_daily_limit', 3)),
            'daily_usd' => $routes->get('resume_extract')?->daily_usd, 'editable_member_limits' => true, 'shared_credit_wallet' => true];
        return $limits;
    }

    public function saveFeatureLimits(Request $request, string $feature, AiAdminAccess $access, AiFeatureRouting $routing): JsonResponse
    {
        $access->authorize($request->user(), 'ai.manage_quotas');
        abort_unless(in_array($feature, AiFeatureRouting::codes(), true), 404);
        $extract = $feature === 'resume_extract';
        $fixed = in_array($feature, ['daily_challenge_review', 'scenario_generate', 'trend_draft'], true);
        $shared = AiFeatureCatalog::usesSharedCredits($feature);
        $lesson = $feature === AiFeatureCatalog::LESSON_ASSISTANT;
        $data = $request->validate([
            'output_token_limit' => $lesson ? ['sometimes', 'required', 'integer', 'between:50,5000'] : ['missing'],
            'lesson_context_bytes' => $lesson ? ['sometimes', 'required', 'integer', 'between:6000,18000'] : ['missing'],
            'lesson_history_messages' => $lesson ? ['sometimes', 'required', 'integer', Rule::in([0, 2, 4, 6, 8, 10, 12])] : ['missing'],
            'request_daily_limit' => $fixed || $shared ? ['prohibited'] : ['sometimes', 'required', 'integer', 'between:1,20'],
            'credit_tariff' => $fixed || $extract ? ['prohibited'] : ['sometimes', 'required', 'integer', AiFeatureCatalog::requiresPositiveCredits($feature) ? 'between:1,100000' : 'between:0,100000'],
            'daily_usd' => $shared ? ['prohibited'] : ['sometimes', 'nullable', 'numeric', 'min:0', 'max:100000'],
        ]);
        $routing->saveUsageLimits($feature, $data, $request->user()->id, $access);
        return response()->json(['saved' => true]);
    }

    private function authorizeMemberLookup(Request $request, AiAdminAccess $access): bool
    {
        // A credit operator can inspect a wallet without receiving quota mutation permission.
        $actor = $request->user();
        $creditOperator = StaffAccess::allows($actor, 'ai_credits.view') && StaffAccess::allows($actor, 'ai_credits.assign');
        abort_unless($creditOperator || StaffAccess::allows($actor, 'ai_usage.assign'), 403);
        $permission = $creditOperator ? 'ai.manage_credits' : 'ai.manage_quotas';
        $access->authorize($request->user(), $permission);
        return $permission === 'ai.manage_credits';
    }

    /** Search is opt-in, minimum 2 characters, and never enumerates the entire directory. */
    public function members(Request $request, AiAdminAccess $access): JsonResponse
    {
        $this->authorizeMemberLookup($request, $access);
        $input = $request->validate(['q' => ['required', 'string', 'min:2', 'max:80']]);
        $needle = mb_strtolower(trim($input['q']));
        if (mb_strlen($needle) < 2) {
            throw \Illuminate\Validation\ValidationException::withMessages(['q' => 'Enter at least two characters.']);
        }
        // Use a portable explicit escape character; wildcard input is literal, not a directory query.
        $escaped = str_replace(['!', '%', '_'], ['!!', '!%', '!_'], $needle);
        $pattern = "%{$escaped}%";
        // Administrators may also use member AI and already support audited manual grants.
        // Include their accounts in lookup, but do not change automatic grant eligibility.
        $members = DB::table('users')
            ->when(! StaffAccess::unrestricted($request->user()), fn ($query) => $query->where('is_admin', false))
            ->where(function ($query) use ($pattern): void {
                $query->whereRaw("LOWER(email) LIKE ? ESCAPE '!'", [$pattern])
                    ->orWhereRaw("LOWER(name) LIKE ? ESCAPE '!'", [$pattern]);
            })->orderByRaw('CASE WHEN LOWER(email) = ? OR LOWER(name) = ? THEN 0 ELSE 1 END', [$needle, $needle])
            ->orderBy('id')->limit(12)->get(['id', 'name', 'email', 'is_admin', 'status'])
            ->map(fn ($member) => [...(array) $member, 'id' => (int) $member->id, 'is_admin' => (bool) $member->is_admin]);

        return response()->json(['members' => $members]);
    }

    public function syncAllowance(Request $request, int $user, AiAdminAccess $access): JsonResponse
    {
        $access->authorize($request->user(), 'ai.manage_credits');
        $member = User::query()->findOrFail($user);
        abort_if(! config('pm-ai.enabled') || $member->is_admin || $member->status !== 'active' || ! $member->email_verified_at, 422, 'Automatic plan credits require the enabled AI gateway and an active, verified non-administrator member.');
        app(\App\Domain\AI\Services\AiMemberAllowance::class)->sync($member);
        return response()->json(['wallet' => app(\App\Domain\AI\Services\AiCreditService::class)->balance($user)]);
    }

    /** Member detail is owner-scoped by an explicit admin permission, with no private prompt text. */
    public function member(Request $request, int $user, AiAdminAccess $access,
        CurrentMemberPlan $plans): JsonResponse
    {
        $canCredits = $this->authorizeMemberLookup($request, $access);
        $member = User::query()->findOrFail($user);
        abort_unless(StaffAccess::mayAccessMemberAccount($request->user(), $member), 403);
        $membership = $plans->details($member);
        $plan = $membership['code'];
        $planLimit = AiMemberConcurrency::planLimit(AiMemberConcurrency::current([$plan]), AiMemberConcurrency::hardLimit());
        $concurrent = ['used' => 0, 'pending' => AiMemberConcurrency::pending((int) $member->id),
            'limit' => AiMemberConcurrency::limit((int) $member->id, $plan, $planLimit)];
        $wallet = $canCredits ? app(\App\Domain\AI\Services\AiCreditService::class)->balance((int) $member->id) : null;
        $requests = DB::table('ai_requests')->where('user_id', $member->id)
            ->orderByDesc('id')->limit(15)
            ->get(['request_uuid', 'feature_code', 'status', 'input_tokens', 'output_tokens',
                'error_code', 'created_at',
                ...($canCredits ? ['final_charge', 'cost_usd', 'provider_request_id'] : [])]);

        return response()->json([
            'member' => $member->only(['id', 'name', 'email', 'is_admin', 'status']),
            'can_sync_allowance' => StaffAccess::allows($request->user(), 'ai_usage.assign') && ! $member->is_admin && $member->status === 'active' && $member->email_verified_at !== null && (bool) config('pm-ai.enabled'),
            'plan' => $plan, 'membership' => $membership, 'plan_concurrency' => $planLimit,
            'overrides' => StaffAccess::allows($request->user(), 'ai_usage.assign') && $access->allows($request->user(), 'ai.manage_quotas') ? DB::table('ai_chat_user_overrides')
                ->where('user_id', $member->id)->whereIn('feature_scope', [AiMemberConcurrency::SCOPE, ...AiMemberConcurrency::LEGACY_SCOPES])
                ->where('status', 'active')->whereNotNull('max_concurrent')
                ->where(fn ($query) => $query->whereNull('ends_at_utc')->orWhere('ends_at_utc', '>', now()))
                ->orderByDesc('id')->limit(40)->get(['id', 'user_id', 'feature_scope', 'status', 'starts_at_utc', 'ends_at_utc', 'max_concurrent', 'reason']) : [],
            'concurrent' => $concurrent,
            'wallet' => $canCredits ? ($wallet ?? ['available' => 0, 'reserved' => 0, 'spent_lifetime' => 0]) : null,
            'requests' => $requests,
            'grants' => $canCredits ? DB::table('ai_credit_grants')->where('user_id', $member->id)
                ->orderByDesc('id')->limit(10)
                ->get(['id', 'source', 'source_ref', 'total', 'available', 'reserved', 'consumed', 'expires_at']) : [],
        ]);
    }
}
