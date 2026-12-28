<?php

namespace App\Domain\AI\Services;

use App\Domain\AI\Support\AiFailure;
use Illuminate\Support\Facades\Crypt;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

/** Meter synchronous provider calls without storing private input; optional member reservations use the shared ledger. */
final class AiDirectUsage
{
    public function __construct(private readonly AiBudgetService $budget) {}

    public function begin(string $feature, string $model, array $price, float $estimate, array $credential, ?string $runTable = null, ?int $runId = null, string $provider = 'openai', string $subjectType = 'workspace_direct', ?int $subjectId = null, ?int $memberId = null, int $hold = 0, ?int $creditRate = null, ?int $outputCeiling = null, ?string $connectionFingerprint = null): int
    {
        return DB::transaction(function () use ($feature, $model, $price, $estimate, $credential, $runTable, $runId, $provider, $subjectType, $subjectId, $memberId, $hold, $creditRate, $outputCeiling, $connectionFingerprint): int {
            if ($memberId !== null) {
                $member = \App\Models\User::query()->whereKey($memberId)->lockForUpdate()->first(['id', 'status', 'is_admin', 'email_verified_at']);
                if (! $member || $member->is_admin || $member->status !== 'active' || ! $member->hasVerifiedEmail()) {
                    throw new AiFailure('NOT_ENTITLED', 403);
                }
                if ($feature === 'resume_extract' && AiMemberConcurrency::blocking(DB::table('ai_requests')->where('user_id', $memberId)->where('feature_code', $feature))->exists()) throw new AiFailure('RECONCILING', 409);
                $membership = app(\App\Domain\Billing\Queries\CurrentMemberPlan::class)->fresh($member);
                $plan = $membership['code'];
                app(\App\Domain\Billing\Queries\ModuleAccess::class)->forget();
                if ($feature === 'resume_extract') {
                    if (! \App\Domain\Billing\Queries\MemberFeatureAccess::resumeAi($plan)
                        || ($membership['source'] === 'complimentary' && ! AiAllowancePolicy::allowsComplimentary($plan))) {
                        throw new AiFailure('NOT_ENTITLED', 403);
                    }
                    AiFeatureCatalog::assertAssistantTariff($feature, (int) $creditRate);
                    if ($hold < 1) throw new AiFailure('AI_CREDIT_RATE_NOT_CONFIGURED', 503);
                }
                if (! \App\Support\Admin\ModuleControl::allowsAi($feature)) throw new AiFailure('FEATURE_DISABLED', 503);
                AiMemberPeriodLimits::admit($memberId, $plan, $feature, $outputCeiling ?? 0);
                AiMemberConcurrency::assertAvailable($memberId, $plan);
                $price['member_credit_rate'] = $creditRate;
            }
            if (! empty($price['provider_managed_image_tool'])) $price['estimated_image_cost_usd'] = $estimate;
            $id = DB::table('ai_requests')->insertGetId([
                'request_uuid' => (string) Str::uuid(), 'client_key' => $connectionFingerprint, 'feature_code' => $feature, 'subject_type' => $subjectType, 'subject_id' => $subjectId,
                'user_id' => $memberId, 'estimated_hold' => $hold,
                ...($outputCeiling !== null ? ['max_output_tokens' => $outputCeiling] : []),
                'status' => 'running', 'provider' => $provider, 'model' => $model, 'payload_encrypted' => Crypt::encryptString('{}'),
                'model_price_snapshot' => json_encode($price, JSON_THROW_ON_ERROR), 'lease_until' => now()->addMinutes(3),
                'created_at' => now(), 'updated_at' => now(),
            ]);
            $this->budget->reserveAmount($id, $feature, $estimate, editorialImage: in_array($subjectType, ['course_image', 'course_lesson_image', 'course_image_test'], true));
            $this->budget->reserveCredential($id, $credential);
            if ($memberId !== null && $hold > 0) app(AiCreditService::class)->reserve($memberId, $id, $hold);
            if ($runId && in_array($runTable, ['post_check_runs', 'comment_check_runs'], true)) {
                DB::table($runTable)->where('id', $runId)->update(['workspace_accounted' => true, 'credential_ref' => $credential['ref'], 'credential_day' => now('UTC')->toDateString()]);
            }
            return $id;
        }, 3);
    }

    public function settle(int $id, mixed $input, mixed $output, mixed $cached = 0, ?string $errorCode = null, ?array $toolUsage = null): void
    {
        if (! is_numeric($input) || ! is_numeric($output) || ! is_numeric($cached) || $input < 0 || $output < 0 || $cached < 0 || $cached > $input) {
            $this->unknown($id);
            throw new AiFailure('PROVIDER_STATUS_UNKNOWN', 503);
        }
        DB::transaction(function () use ($id, $input, $output, $cached, $errorCode, $toolUsage): void {
            $row = DB::table('ai_requests')->where('id', $id)->lockForUpdate()->first();
            if (! $row || $row->status !== 'running') {
                if ($row?->user_id !== null && $row->status === 'provider_status_unknown') throw new AiFailure('RECONCILING', 503);
                return;
            }
            $price = json_decode($row->model_price_snapshot, true, 512, JSON_THROW_ON_ERROR);
            $amount = ($input - $cached) * (float) $price['input'] + $cached * (float) $price['cached'] + $output * (float) $price['output'];
            if (isset($price['web_search_price_usd'])) {
                $calls = $toolUsage['web_search_calls'] ?? null;
                if (! is_int($calls) || $calls < 0) throw new AiFailure('PROVIDER_STATUS_UNKNOWN', 503);
                $amount += $calls * (float) $price['web_search_price_usd'] * 1000000;
                $price['web_search_calls'] = $calls;
            }
            if (isset($price['image_tool_price'])) {
                // A text-only cover request must report separate tool usage. Never settle using only the mainline price.
                $toolInput = $toolUsage['input_tokens'] ?? null;
                $toolOutput = $toolUsage['output_tokens'] ?? null;
                $textInput = $toolUsage['input_tokens_details']['text_tokens'] ?? null;
                $imageInput = $toolUsage['input_tokens_details']['image_tokens'] ?? null;
                if (! is_int($toolInput) || ! is_int($toolOutput) || $toolInput < 0 || $toolOutput <= 0 || $textInput !== $toolInput || $imageInput !== 0) {
                    throw new AiFailure('PROVIDER_STATUS_UNKNOWN', 503);
                }
                $toolPrice = $price['image_tool_price'];
                // No discount is assumed when the provider does not report cached tool tokens.
                $amount += $toolInput * (float) $toolPrice['input'] + $toolOutput * (float) $toolPrice['output'];
                $input += $toolInput;
                $output += $toolOutput;
            }
            if (! empty($price['provider_managed_image_tool'])) {
                // The provider selects its own renderer. Use the reserved image allowance as
                // an explicitly estimated cost, rather than silently recording text-only cost.
                $toolInput = $toolUsage['input_tokens'] ?? null;
                $toolOutput = $toolUsage['output_tokens'] ?? null;
                if (is_int($toolInput) && $toolInput >= 0) $input += $toolInput;
                if (is_int($toolOutput) && $toolOutput >= 0) $output += $toolOutput;
                $hold = $price['estimated_image_cost_usd'] ?? null;
                if ($hold === null) throw new AiFailure('PROVIDER_STATUS_UNKNOWN', 503);
                $amount = max($amount, (float) $hold * 1000000);
                $price['cost_estimated'] = true;
            }
            $cost = number_format($amount / 1000000, 9, '.', '');
            $this->budget->finish($id, $cost);
            $charge = 0;
            if ($row->user_id !== null && (int) $row->estimated_hold > 0) {
                $charge = $errorCode === null ? ResumeCreditPricing::settle(['input_tokens' => $input, 'output_tokens' => $output], (int) $price['member_credit_rate'], (int) $row->estimated_hold) : 0;
                app(AiCreditService::class)->finish((int) $row->user_id, $id, $charge);
            }
            if ($row->credential_ref && ! in_array($row->subject_type, ['workspace_credential_test', 'course_image_test'], true)) DB::afterCommit(fn () => app(AiCredentialHealth::class)->success($row->credential_ref));
            DB::table('ai_requests')->where('id', $id)->update(['model_price_snapshot'=>json_encode($price, JSON_THROW_ON_ERROR), 'final_charge' => $charge, 'status' => $errorCode === null ? 'completed' : 'failed', 'error_code' => $errorCode, 'input_tokens' => (int) $input, 'cached_tokens' => (int) $cached, 'output_tokens' => (int) $output, 'cost_usd' => $cost, 'completed_at' => now(), 'lease_until' => null, 'updated_at' => now()]);
        }, 3);
    }

    public function reject(int $id, string $code): void
    {
        DB::transaction(function () use ($id, $code): void {
            $row = DB::table('ai_requests')->where('id', $id)->lockForUpdate()->first();
            if (! $row || $row->status !== 'running') return;
            $this->budget->finish($id, null);
            if ($row->user_id !== null && (int) $row->estimated_hold > 0) app(AiCreditService::class)->finish((int) $row->user_id, $id, 0);
            DB::table('ai_requests')->where('id', $id)->update(['status' => 'failed', 'error_code' => $code, 'completed_at' => now(), 'lease_until' => null, 'updated_at' => now()]);
        }, 3);
    }

    public function unknown(int $id): void
    {
        // Keep the financial reservation for operator reconciliation, never resend automatically.
        DB::table('ai_requests')->where('id', $id)->where('status', 'running')->update(['status' => 'provider_status_unknown', 'error_code' => 'RECONCILING', 'updated_at' => now()]);
    }
}
