<?php

namespace App\Http\Controllers\Admin\AI;

use App\Domain\AI\Services\AiAdminAccess;
use App\Domain\AI\Services\AiAllowancePolicy;
use App\Domain\Billing\Queries\MembershipCatalog;
use App\Domain\AI\Services\AiMemberPeriodLimits;
use App\Http\Controllers\Controller;
use App\Models\User;
use App\Support\Admin\StaffAccess;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;

final class MemberPeriodLimitController extends Controller
{
    public function show(Request $request, AiAdminAccess $access): JsonResponse
    {
        $access->authorize($request->user(), 'ai.manage_quotas');
        $data = $request->validate(['user_id' => ['nullable', 'integer', 'min:1'], 'plan' => ['nullable','prohibits:user_id',Rule::in(AiAllowancePolicy::policyCodes())]]);
        $id = $data['user_id'] ?? null;
        abort_unless(StaffAccess::allows($request->user(), $id === null ? 'ai_usage.manage' : 'ai_usage.assign'), 403);
        if ($id !== null) User::query()->where('is_admin', false)->findOrFail($id);
        return response()->json(['plans' => $id === null ? app(MembershipCatalog::class)->plans()->values()->map(fn ($plan) => ['value'=>$plan->code, 'label'=>$plan->name]) : [], 'features' => AiMemberPeriodLimits::features(), 'policies' => DB::table('ai_member_period_limits')
            ->where('audience', $id ? 'member:'.$id : AiMemberPeriodLimits::planAudience($data['plan'] ?? 'free'))->orderBy('feature')->get(['feature','period','responses','output_tokens'])]);
    }

    public function save(Request $request, AiAdminAccess $access): JsonResponse
    {
        $access->authorize($request->user(), 'ai.manage_quotas');
        $data = $request->validate([
            'user_id' => ['nullable','integer','min:1'], 'plan' => ['nullable','prohibits:user_id',Rule::in(AiAllowancePolicy::policyCodes())], 'feature' => ['required',Rule::in(AiMemberPeriodLimits::features())],
            'enabled' => ['required','boolean'], 'period' => ['required',Rule::in(['day','week','month'])],
            'responses' => ['required','integer','between:0,1000000'],
            'output_tokens' => ['nullable','integer','between:0,1000000000'],
            'reason' => ['required','string','max:500'],
        ]);
        abort_unless(StaffAccess::allows($request->user(), isset($data['user_id']) ? 'ai_usage.assign' : 'ai_usage.manage'), 403);
        DB::transaction(function () use ($request,$access,$data): void {
            $id = $data['user_id'] ?? null;
            if ($id !== null) {
                User::query()->whereKey($id)->where('is_admin', false)->lockForUpdate()->firstOrFail();
            } else {
                User::query()->orderBy('id')->lockForUpdate()->first(['id']);
            }
            $key = ['audience' => $id ? 'member:'.$id : AiMemberPeriodLimits::planAudience($data['plan'] ?? 'free'), 'feature' => $data['feature']];
            $record = DB::table('ai_member_period_limits')->where($key)->lockForUpdate()->first();
            $next = ['period' => $data['period'], 'responses' => $data['responses'], 'output_tokens' => $data['output_tokens'] ?? null];
            if ($data['enabled']) {
                if ($record) {
                    DB::table('ai_member_period_limits')->where('id',$record->id)->update($next+['updated_at'=>now()]);
                    $recordId = $record->id;
                } else {
                    $recordId = DB::table('ai_member_period_limits')->insertGetId($key+$next+['user_id'=>$id,'created_at'=>now(),'updated_at'=>now()]);
                }
            } else {
                if (!$record) return;
                $recordId = $record->id;
                DB::table('ai_member_period_limits')->where('id',$recordId)->delete();
            }
            $access->audit($request->user()->id,'member.period_limits','ai_member_period_limits',$recordId,
                $record ? (array) $record : null, $data['enabled'] ? $key+$next : null, $data['reason']);
        },3);
        return response()->json(['saved'=>true]);
    }

    public function directory(Request $request, AiAdminAccess $access): JsonResponse
    {
        $actor = $request->user();
        $creditOperator = StaffAccess::allows($actor, 'ai_credits.view') && StaffAccess::allows($actor, 'ai_credits.assign');
        abort_unless($creditOperator || StaffAccess::allows($actor, 'ai_usage.assign'), 403);
        $access->authorize($actor, $creditOperator ? 'ai.manage_credits' : 'ai.manage_quotas');
        $data = $request->validate([
            'tab' => ['required', Rule::in(['all', 'new'])],
            'page' => ['nullable', 'integer', 'between:1,1000000'],
            'q' => ['nullable', 'string', 'max:80'],
        ]);
        $query = DB::table('users')->where('is_admin', false);
        if ($data['tab'] === 'new') {
            $query->where('created_at', '>=', now()->subDays(7));
        }
        $needle = mb_strtolower(trim($data['q'] ?? ''));
        if ($needle !== '') {
            $pattern = '%'.str_replace(['!', '%', '_'], ['!!', '!%', '!_'], $needle).'%';
            $query->where(function ($query) use ($needle, $pattern): void {
                if (ctype_digit($needle)) {
                    // Treat a number as an exact ID rather than matching unrelated emails.
                    // Zero and out-of-range input cannot match a member ID.
                    $id = filter_var($needle, FILTER_VALIDATE_INT, ['options' => ['min_range' => 1]]);
                    $query->where('id', $id === false ? 0 : $id);
                    return;
                }
                $query->whereRaw("LOWER(name) LIKE ? ESCAPE '!'", [$pattern])
                    ->orWhereRaw("LOWER(email) LIKE ? ESCAPE '!'", [$pattern]);
            });
        }
        $rows = $query->orderByDesc('created_at')->orderByDesc('id')
            ->simplePaginate(15, ['id','name','email','status','created_at'], 'page', $data['page'] ?? 1);
        return response()->json(['members' => $rows->items(), 'has_more' => $rows->hasMorePages()]);
    }
}
