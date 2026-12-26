<?php

namespace App\Http\Controllers\Admin\AI;

use App\Domain\AI\Services\AiAdminAccess;
use App\Domain\AI\Services\AiAllowancePolicy;
use App\Domain\AI\Services\AiMemberConcurrency;
use App\Http\Controllers\Controller;
use App\Models\User;
use App\Support\Admin\StaffAccess;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;

final class AiQuotaAdminController extends Controller
{
    public function index(Request $request, AiAdminAccess $access): JsonResponse
    {
        $access->authorize($request->user(), 'ai.manage_quotas');
        return response()->json([
            'policies' => DB::table('ai_chat_limit_policies')->orderByDesc('id')->limit(100)->get(),
            'overrides' => DB::table('ai_chat_user_overrides')->orderByDesc('id')->limit(100)
                ->get(['id', 'user_id', 'feature_scope', 'max_daily', 'max_cycle',
                    'max_per_conversation', 'max_concurrent', 'max_cycle_tokens', 'starts_at_utc',
                    'ends_at_utc', 'created_by', 'reason', 'status']),
            'allowances' => DB::table('ai_plan_allowances')->orderByDesc('id')->limit(30)->get(),
        ]);
    }

    /** Preview a member's effective quotas without changing their counters or wallet. */
    public function preview(Request $request, AiAdminAccess $access,
        \App\Domain\AI\Services\AiChatQuotaService $quotas): JsonResponse
    {
        $access->authorize($request->user(), 'ai.manage_quotas');
        $data = $request->validate([
            'user_id' => ['required', 'integer', 'exists:users,id'],
            'feature' => ['required', Rule::in(['pmp', 'ask_ai'])],
            'conversation_id' => ['nullable', 'integer', 'min:1'],
        ]);
        $member = User::findOrFail($data['user_id']);
        abort_unless(StaffAccess::mayAccessMemberAccount($request->user(), $member), 403);
        try {
            $result = $quotas->summary($member,
                $data['feature'] === 'pmp' ? 'pmp_explain' : 'ask_ai',
                $data['conversation_id'] ?? null);
            $result['user_id'] = $member->id;
            $result['credits_available'] = app(\App\Domain\AI\Services\AiCreditService::class)->balance((int) $member->id)['available'];
            return response()->json($result);
        } catch (\App\Domain\AI\Support\AiFailure $e) {
            return response()->json(['code' => $e->safeCode], $e->httpStatus);
        }
    }

    /** Retired mutation endpoints cannot silently publish ineffective reply policies. */
    public function publishPolicy(Request $request, AiAdminAccess $access): JsonResponse
    {
        $access->authorize($request->user(), 'ai.manage_quotas');
        return response()->json(['message' => 'Reply limits have been retired. Configure shared concurrency in Plan credits & limits.'], 410);
    }

    public function override(Request $request, AiAdminAccess $access): JsonResponse
    {
        $access->authorize($request->user(), 'ai.manage_quotas');
        return response()->json(['message' => 'Individual reply limits have been retired. Use the shared wallet and membership concurrency settings.'], 410);
    }

    /** Restrict a member's shared concurrency without restoring retired reply limits. */
    public function saveMemberConcurrency(Request $request, int $user, AiAdminAccess $access,
        \App\Domain\Billing\Queries\CurrentMemberPlan $plans): JsonResponse
    {
        $access->authorize($request->user(), 'ai.manage_quotas');
        $data = $request->validate([
            'max_concurrent' => ['required', 'integer', 'min:0', 'max:'.AiMemberConcurrency::hardLimit()],
            'ends_at' => ['nullable', 'date', 'after:now'],
            'reason' => ['required', 'string', 'max:500'],
        ]);
        DB::transaction(function () use ($request, $user, $access, $plans, $data): void {
            // Serialize with wallet-funded request admission and other overrides for this user.
            $member = User::query()->whereKey($user)->lockForUpdate()->firstOrFail();
            abort_unless(StaffAccess::mayAccessMemberAccount($request->user(), $member), 403);
            $plan = $plans->code($member);
            $maximum = AiMemberConcurrency::planLimit(AiMemberConcurrency::current([$plan]), AiMemberConcurrency::hardLimit());
            if ((int) $data['max_concurrent'] > $maximum) {
                throw ValidationException::withMessages(['max_concurrent' => 'A member restriction cannot exceed the current membership limit.']);
            }
            $current = DB::table('ai_chat_user_overrides')->where('user_id', $user)
                ->where('feature_scope', AiMemberConcurrency::SCOPE)->where('status', 'active')
                ->where(fn ($query) => $query->whereNull('ends_at_utc')->orWhere('ends_at_utc', '>', now()));
            $previous = (clone $current)->get(['id', 'max_concurrent', 'ends_at_utc']);
            $current->update(['status' => 'revoked', 'updated_at' => now()]);
            $id = DB::table('ai_chat_user_overrides')->insertGetId([
                'user_id' => $user, 'feature_scope' => AiMemberConcurrency::SCOPE,
                'max_concurrent' => (int) $data['max_concurrent'], 'starts_at_utc' => now(),
                'ends_at_utc' => isset($data['ends_at']) ? \Illuminate\Support\Carbon::parse($data['ends_at'])->utc() : null,
                'reason' => $data['reason'], 'created_by' => $request->user()->id,
                'status' => 'active', 'created_at' => now(), 'updated_at' => now(),
            ]);
            $access->audit($request->user()->id, 'chat_override.concurrency', 'ai_chat_user_overrides', $id,
                ['replaced' => $previous->all()], ['user_id' => $user, 'max_concurrent' => (int) $data['max_concurrent'], 'ends_at' => $data['ends_at'] ?? null], $data['reason']);
        }, 3);
        return response()->json(['saved' => true]);
    }

    public function saveConcurrency(Request $request, AiAdminAccess $access): JsonResponse
    {
        $access->authorize($request->user(), 'ai.manage_quotas');
        $range = ['required', 'integer', 'min:0', 'max:'.AiMemberConcurrency::hardLimit()];
        $data = $request->validate([
            'revision' => ['required', 'string', 'size:64'],
            'limits' => ['required', 'array:'.implode(',', AiAllowancePolicy::policyCodes())],
            ...collect(AiAllowancePolicy::policyCodes())->mapWithKeys(fn ($plan) => ["limits.$plan" => $range])->all(),
        ]);
        DB::transaction(function () use ($request, $access, $data): void {
            DB::table('users')->orderBy('id')->lockForUpdate()->first(['id']);
            $this->writeConcurrency($request, $data, $access);
        }, 3);
        return response()->json(['saved' => true]);
    }

    private function writeConcurrency(Request $request, array $data, AiAdminAccess $access): void
    {
        $settings = AiMemberConcurrency::settings();
        if (! hash_equals($settings['revision'], $data['revision'])) {
            throw ValidationException::withMessages(['limits' => 'AI concurrency settings changed. Refresh before saving.']);
        }
        foreach (AiAllowancePolicy::policyCodes() as $plan) {
            $limit = (int) $data['limits'][$plan];
            $version = (int) DB::table('ai_chat_limit_policies')->where('plan_code', $plan)
                ->where('feature_scope', AiMemberConcurrency::SCOPE)->max('version') + 1;
            // Store a central policy for every plan, freezing inherited limits on first save.
            if ($version > 1 && $settings['limits'][$plan] === $limit) continue;
            $id = DB::table('ai_chat_limit_policies')->insertGetId([
                'plan_code' => $plan, 'feature_scope' => AiMemberConcurrency::SCOPE, 'version' => $version,
                'max_daily' => 0, 'max_cycle' => 0, 'max_per_conversation' => 0,
                'max_concurrent' => $limit, 'max_cycle_tokens' => null,
                'active_from_utc' => now(), 'enabled' => true, 'approved_by' => $request->user()->id,
                'created_at' => now(), 'updated_at' => now(),
            ]);
            $access->audit($request->user()->id, 'chat_concurrency.publish', 'ai_chat_limit_policies', $id,
                ['max_concurrent' => $settings['limits'][$plan]], ['plan' => $plan, 'max_concurrent' => $limit, 'version' => $version],
                'Shared member AI concurrency settings.');
        }
    }

    public function revokeOverride(Request $request, int $override, AiAdminAccess $access): JsonResponse
    {
        $access->authorize($request->user(), 'ai.manage_quotas');
        $data = $request->validate(['reason' => ['required', 'string', 'max:500']]);
        DB::transaction(function () use ($request, $override, $access, $data): void {
            $userId = DB::table('ai_chat_user_overrides')->where('id', $override)->value('user_id');
            abort_unless($userId, 404);
            $member = User::query()->whereKey($userId)->lockForUpdate()->firstOrFail();
            abort_unless(StaffAccess::mayAccessMemberAccount($request->user(), $member), 403);
            $row = DB::table('ai_chat_user_overrides')->where('id', $override)
                ->lockForUpdate()->first();
            abort_unless($row, 404);
            if ($row->status !== 'active') {
                return;
            }
            DB::table('ai_chat_user_overrides')->where('id', $override)
                ->update(['status' => 'revoked', 'updated_at' => now()]);
            $access->audit($request->user()->id, 'chat_override.revoke',
                'ai_chat_user_overrides', $override, ['status' => $row->status],
                ['status' => 'revoked'], $data['reason']);
        });
        return response()->json(['status' => 'revoked']);
    }

    /** One atomic save for all membership allowances; never issues or removes wallet credits here. */
    public function savePlanAllowances(Request $request, AiAdminAccess $access): JsonResponse
    {
        $access->authorize($request->user(), 'ai.manage_credits');
        $data = $request->validate([
            'revision' => ['required', 'string', 'size:64'],
            'amounts' => ['required', 'array:'.implode(',', AiAllowancePolicy::policyCodes())],
            ...collect(AiAllowancePolicy::policyCodes())->mapWithKeys(fn ($plan) => ["amounts.$plan" => ['required', 'integer', 'between:0,100000']])->all(),
        ]);
        DB::transaction(function () use ($request, $data, $access): void {
            DB::table('users')->orderBy('id')->lockForUpdate()->first(['id']);
            $this->writeAllowances($request, $data, $access);
        });
        return response()->json(['saved' => true]);
    }

    private function writeAllowances(Request $request, array $data, AiAdminAccess $access): void
    {
        $current = AiAllowancePolicy::current();
        if (! hash_equals(AiAllowancePolicy::revision($current), $data['revision'])) {
            throw ValidationException::withMessages(['amounts' => 'AI allowances changed. Refresh data before saving.']);
        }
        foreach (AiAllowancePolicy::policyCodes() as $plan) {
            $row = $current->get($plan);
            $previous = $plan === 'free' ? AiAllowancePolicy::freeAmount($current) : (int) ($row->monthly_credits ?? 0);
            $amount = (int) $data['amounts'][$plan];
            $auto = $plan === 'free' ? true : (bool) ($row->auto_issue ?? config('pm-ai.subscription_grants_enabled'));
            $complimentary = $plan === 'free' ? false : (bool) ($row->include_complimentary ?? config('pm-ai.allow_demo_credit_grants'));
            $nextAuto = $plan === 'free' ? $auto : ($data['allocation'][$plan]['auto_issue'] ?? $auto);
            $nextComplimentary = $plan === 'free' ? $complimentary : ($data['allocation'][$plan]['include_complimentary'] ?? $complimentary);
            if ($row && $previous === $amount && $auto === $nextAuto && $complimentary === $nextComplimentary) continue;
            $result = AiAllowancePolicy::publish($plan, $amount,
                $nextAuto, $nextComplimentary,
                now(), (int) $request->user()->id);
            $access->audit($request->user()->id, 'allowance.publish', 'ai_plan_allowances', $result['id'],
                ['credits' => $previous, 'auto_issue' => $auto, 'include_complimentary' => $complimentary], ['plan' => $plan, 'credits' => $amount, 'auto_issue' => $nextAuto, 'include_complimentary' => $nextComplimentary, 'version' => $result['version']],
                'Central membership AI allowance settings.');
        }
    }

    /** One save for the visible central settings; both changes commit or neither does. */
    public function savePlanConfiguration(Request $request, AiAdminAccess $access): JsonResponse
    {
        $data = $request->validate([
            'allowances' => ['required_without:concurrency', 'array:revision,amounts,allocation'],
            'concurrency' => ['required_without:allowances', 'array:revision,limits'],
            'allowances.revision' => ['required_with:allowances', 'string', 'size:64'],
            'allowances.amounts' => ['required_with:allowances', 'array:'.implode(',', AiAllowancePolicy::policyCodes())],
            'allowances.allocation' => ['required_with:allowances', 'array:'.implode(',', AiAllowancePolicy::policyCodes(true))],
            'concurrency.revision' => ['required_with:concurrency', 'string', 'size:64'],
            'concurrency.limits' => ['required_with:concurrency', 'array:'.implode(',', AiAllowancePolicy::policyCodes())],
            ...collect(AiAllowancePolicy::policyCodes())->mapWithKeys(fn ($plan) => [
                "allowances.amounts.$plan" => ['required_with:allowances', 'integer', 'between:0,100000'],
                "concurrency.limits.$plan" => ['required_with:concurrency', 'integer', 'min:0', 'max:'.AiMemberConcurrency::hardLimit()],
            ])->all(),
            ...collect(AiAllowancePolicy::policyCodes(true))->mapWithKeys(fn ($plan) => [
                "allowances.allocation.$plan" => ['required_with:allowances', 'array:auto_issue,include_complimentary'],
                "allowances.allocation.$plan.auto_issue" => ['required_with:allowances', 'boolean'],
                "allowances.allocation.$plan.include_complimentary" => ['required_with:allowances', 'boolean'],
            ])->all(),
        ]);
        if (isset($data['allowances'])) $access->authorize($request->user(), 'ai.manage_credits');
        if (isset($data['concurrency'])) $access->authorize($request->user(), 'ai.manage_quotas');
        DB::transaction(function () use ($request, $data, $access): void {
            DB::table('users')->orderBy('id')->lockForUpdate()->first(['id']);
            if (isset($data['allowances'])) $this->writeAllowances($request, $data['allowances'], $access);
            if (isset($data['concurrency'])) $this->writeConcurrency($request, $data['concurrency'], $access);
        }, 3);

        return response()->json(['saved' => true]);
    }

    public function publishAllowance(Request $request, AiAdminAccess $access): JsonResponse
    {
        $access->authorize($request->user(), 'ai.manage_credits');
        $data = $request->validate([
            'plan_code' => ['required', Rule::in(AiAllowancePolicy::policyCodes(true))],
            'monthly_credits' => ['required', 'integer', 'min:0', 'max:100000'],
            'auto_issue' => ['sometimes', 'boolean'],
            'include_complimentary' => ['sometimes', 'boolean'],
            'active_from_utc' => ['sometimes', 'required', 'date', 'after_or_equal:now'],
            'reason' => ['required', 'string', 'max:500'],
        ]);
        $version = DB::transaction(function () use ($request, $data, $access): int {
            // Serialize version allocation across different administrators using one shared row.
            DB::table('users')->orderBy('id')->lockForUpdate()->first(['id']);
            $result = AiAllowancePolicy::publish($data['plan_code'], (int) $data['monthly_credits'],
                $data['auto_issue'] ?? true, $data['include_complimentary'] ?? (bool) config('pm-ai.allow_demo_credit_grants'),
                $data['active_from_utc'] ?? now(), (int) $request->user()->id);
            $version = $result['version'];
            $id = $result['id'];
            $access->audit($request->user()->id, 'allowance.publish', 'ai_plan_allowances',
                $id, null, ['plan' => $data['plan_code'], 'version' => $version], $data['reason']);
            return $version;
        });
        return response()->json(['version' => $version], 201);
    }
}
