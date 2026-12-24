<?php

namespace App\Http\Controllers\Admin\AI;

use App\Domain\AI\Services\AiAdminAccess;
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
        $data = $request->validate(['user_id' => ['nullable', 'integer', 'min:1']]);
        $id = $data['user_id'] ?? null;
        if ($id !== null) abort_unless(StaffAccess::mayAccessMemberAccount($request->user(), User::findOrFail($id)), 403);
        return response()->json(['features' => AiMemberPeriodLimits::features(), 'policies' => DB::table('ai_member_period_limits')
            ->where('audience', $id ? 'member:'.$id : 'free')->orderBy('feature')->get(['feature','period','responses','output_tokens'])]);
    }

    public function save(Request $request, AiAdminAccess $access): JsonResponse
    {
        $access->authorize($request->user(), 'ai.manage_quotas');
        $data = $request->validate([
            'user_id' => ['nullable','integer','min:1'], 'feature' => ['required',Rule::in(AiMemberPeriodLimits::features())],
            'enabled' => ['required','boolean'], 'period' => ['required',Rule::in(['day','week','month'])],
            'responses' => ['required','integer','between:0,1000000'],
            'output_tokens' => ['nullable','integer','between:0,1000000000'],
            'reason' => ['required','string','max:500'],
        ]);
        abort_unless(StaffAccess::allows($request->user(), isset($data['user_id']) ? 'ai_usage.assign' : 'ai_usage.manage'), 403);
        DB::transaction(function () use ($request,$access,$data): void {
            $id = $data['user_id'] ?? null;
            if ($id !== null) {
                $member = User::query()->whereKey($id)->lockForUpdate()->firstOrFail();
                abort_unless(StaffAccess::mayAccessMemberAccount($request->user(), $member),403);
            } else {
                User::query()->orderBy('id')->lockForUpdate()->first(['id']);
            }
            $key = ['audience' => $id ? 'member:'.$id : 'free', 'feature' => $data['feature']];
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
        $access->authorize($request->user(), $access->allows($request->user(),'ai.manage_credits') ? 'ai.manage_credits' : 'ai.manage_quotas');
        $data = $request->validate(['tab'=>['required',Rule::in(['all','new'])], 'page'=>['nullable','integer','between:1,1000000']]);
        $rows = DB::table('users')->where('is_admin', false)
            ->when($data['tab']==='new', fn ($q) => $q->where('created_at','>=',now()->subDays(7)))
            ->orderByDesc('created_at')->orderByDesc('id')
            ->simplePaginate(15,['id','name','email','status','created_at'],'page',$data['page'] ?? 1);
        return response()->json(['members'=>$rows->items(),'has_more'=>$rows->hasMorePages()]);
    }
}
