<?php

namespace App\Domain\AI\Services;

use App\Domain\AI\Support\AiFailure;
use Illuminate\Support\Facades\DB;

/** Provider-USD hard admission budgets; independent of member service credit tariffs. */
final class AiBudgetService
{
    public function reserve(int $requestId, string $feature, array $context, array $prices,
        int $maxOutput, ?string $provider = null, ?\Closure $verifyMemberOutput = null): void
    {
        $prices = app(AiFeatureRouting::class)->snapshot($requestId, $feature, $prices, $context['trend_generation_attempt'] ?? null, $provider, ! empty($context['trend_manual_retry']));
        // Conservative admission estimate; actual usage reconciles after the provider responds.
        $inputChars = max(mb_strlen(json_encode($context, JSON_THROW_ON_ERROR)),
            (int) ($context['context']['estimated_input_chars'] ?? 0));
        $inputEstimate = (int) ceil($inputChars / 2.5) + 800;
        if (isset(AiFeatureCatalog::FEATURES[$feature]) && (! in_array($feature, ['pmp_explain', 'pmp_followup'], true) || config('pm-ai.pmp_external_moderation'))) {
            // Reserve for both paid safety calls using the same provider price.
            $inputEstimate = 2 * $inputEstimate + 2 * $maxOutput + 1600;
            $maxOutput += 2 * max((int) ($prices['compatible_safety_output_tokens'] ?? 0), $feature === 'trend_draft'
                ? \App\Domain\Careers\Services\CareerTrendGeneration::safetyAllowance(pinned: $context['trend_safety_output_tokens'] ?? null) : \App\Domain\AI\Providers\ProviderSafety::MAX_OUTPUT_TOKENS);
        }
        // The member token hold must match the total that settlement can record,
        // including paid input/output classifiers and any compatible fallback route.
        if ($verifyMemberOutput !== null) $verifyMemberOutput($maxOutput);
        if ($feature === 'scenario_generate' && ($context['editorial_brief']['enforce_approved_tags'] ?? false)) {
            // The independent output audit also receives the saved brief. Reserve its input cost.
            $inputEstimate += (int) ceil(mb_strlen(json_encode($context['editorial_brief'], JSON_THROW_ON_ERROR)) / 2.5) + 800;
            $inputEstimate += (int) ceil(mb_strlen(\App\Domain\AI\Providers\ProviderSafety::EDITORIAL_INPUT_INSTRUCTIONS) / 2.5);
        }
        if ($feature === 'scenario_generate' && isset($context['corrective_generation']['issues'])) {
            $inputEstimate += (int) ceil(mb_strlen(\App\Domain\DailyChallenge\Services\CorrectiveGeneration::instructions($context['corrective_generation']['issues'])) / 2.5);
        }
        $usd = max(0.000001, ceil((($inputEstimate * (float) $prices['input']
            + $maxOutput * (float) $prices['output']) / 1000000) * 1.2 * 1000000000) / 1000000000);
        if ($feature === 'trend_draft') {
            $insightsSettings = app(\App\Domain\Careers\Services\CareerTrendSettings::class)->get();
            if (! empty($insightsSettings['budget_per_run']) && is_numeric($insightsSettings['budget_per_run']) && $usd > (float) $insightsSettings['budget_per_run']) {
                throw new AiFailure('INSIGHTS_RUN_BUDGET_EXCEEDED', 503);
            }
        }
        $this->reserveAmount($requestId, $feature, $usd);
    }

    /** Must run inside the same transaction as request creation. */
    public function reserveAmount(int $requestId, string $feature, float $usd, bool $editorialImage = false): void
    {
        $runtime = app(AiRuntimeSettings::class);
        $day = now('UTC')->toDateString();
        $month = now('UTC')->startOfMonth()->toDateString();
        $featureLimit = AiFeatureCatalog::usesSharedCredits($feature) ? null : app(AiFeatureRouting::class)->route($feature)?->daily_usd;
        $limits = [
            ['global-month', $month, $runtime->monthlyBudget()],
            ['global', $day, $runtime->budget('global_daily_budget_usd')],
            ['feature:'.$feature, $day, $featureLimit === null ? null : (float) $featureLimit],
        ];
        if ($editorialImage || in_array($feature, ['scenario_generate', 'trend_draft', 'newsletter_scan', 'newsletter_write', AiFeatureCatalog::TRANSLATION], true)) {
            $limits[] = ['editorial', $day, $runtime->budget('editorial_budget_usd')];
        }
        if ($feature === 'trend_draft') {
            $insightsSettings = app(\App\Domain\Careers\Services\CareerTrendSettings::class)->get();
            if (! empty($insightsSettings['budget_per_day']) && is_numeric($insightsSettings['budget_per_day']) && (float) $insightsSettings['budget_per_day'] > 0) {
                $limits[] = ['insights-day', $day, (float) $insightsSettings['budget_per_day']];
            }
            if (! empty($insightsSettings['budget_per_month']) && is_numeric($insightsSettings['budget_per_month']) && (float) $insightsSettings['budget_per_month'] > 0) {
                $limits[] = ['insights-month', $month, (float) $insightsSettings['budget_per_month']];
            }
        }
        if (in_array($feature, ['newsletter_scan', 'newsletter_write'], true)) {
            $limits[] = ['newsletter-month', $month, (float) app(\App\Domain\Newsletter\Services\NewsletterSettings::class)->get()['monthly_cap']];
        }
        foreach ($limits as [$scope, $date, $limit]) {
            if ($limit !== null && $limit <= 0 && $usd > 0) {
                throw new AiFailure('BUDGET_NOT_CONFIGURED', 503);
            }
            DB::table('ai_budget_usage')->insertOrIgnore(['scope' => $scope, 'utc_day' => $date, 'reserved_usd' => 0, 'spent_usd' => 0]);
            $bucket = DB::table('ai_budget_usage')->where('scope', $scope)->where('utc_day', $date)->lockForUpdate()->first();
            if ($limit !== null && (float) $bucket->spent_usd + (float) $bucket->reserved_usd + $usd > $limit + 0.0000000001) {
                $budgetCode = match (true) {
                    $scope === 'global-month' => 'MONTHLY_AI_BUDGET_REACHED',
                    $scope === 'feature:'.$feature => 'FEATURE_AI_BUDGET_REACHED',
                    $scope === 'insights-month' => 'INSIGHTS_MONTHLY_BUDGET_REACHED',
                    $scope === 'insights-day' => 'INSIGHTS_DAILY_BUDGET_REACHED',
                    $scope === 'newsletter-month' => 'NEWSLETTER_MONTHLY_BUDGET_REACHED',
                    $scope === 'editorial' => 'EDITORIAL_DAILY_BUDGET_REACHED',
                    default => 'DAILY_AI_BUDGET_REACHED',
                };
                throw new AiFailure($budgetCode, 503);
            }
            DB::table('ai_budget_usage')->where('id', $bucket->id)->update([
                'reserved_usd' => number_format((float) $bucket->reserved_usd + $usd, 9, '.', ''), 'version' => $bucket->version + 1,
            ]);
            DB::table('ai_request_budget_allocations')->insert(['request_id' => $requestId, 'bucket_id' => $bucket->id, 'reserved_usd' => number_format($usd, 9, '.', '')]);
            $before = (float) $bucket->spent_usd + (float) $bucket->reserved_usd;
            AiBudgetThreshold::onReservation($scope, $date, $limit, $before, $before + $usd);
        }
    }

    /** Reserve against the credential actually selected at execution, using the existing global hold. */
    public function reserveCredential(int $requestId, array $credential): void
    {
        DB::transaction(function () use ($requestId, $credential): void {
            $request = DB::table('ai_requests')->where('id', $requestId)->lockForUpdate()->first(['status', 'credential_ref']);
            if ($request?->status !== 'running') throw new AiFailure('FEATURE_UNAVAILABLE', 503);
            // A deferred attempt keeps its existing credential reservation. Do not
            // insert the same request/bucket allocation twice or move its hold to a new key.
            if ($request->credential_ref === $credential['ref']) return;
            if ($request->credential_ref !== null) throw new AiFailure('CONFIGURATION_CHANGED', 409);
            $hold = DB::table('ai_request_budget_allocations as a')->join('ai_budget_usage as b', 'b.id', '=', 'a.bucket_id')
                ->where('a.request_id', $requestId)->where('b.scope', 'global')->where('a.finalized', false)->value('a.reserved_usd');
            if ($hold === null) throw new AiFailure('BUDGET_NOT_CONFIGURED', 503);
            $day = now('UTC')->toDateString();
            DB::table('ai_budget_usage')->insertOrIgnore(['scope' => $credential['ref'], 'utc_day' => $day, 'reserved_usd' => 0, 'spent_usd' => 0]);
            $bucket = DB::table('ai_budget_usage')->where('scope', $credential['ref'])->where('utc_day', $day)->lockForUpdate()->first();
            if ($credential['limit'] !== null && ((float) $bucket->spent_usd + (float) $bucket->reserved_usd + (float) $hold > $credential['limit'] + 0.0000000001)) {
                throw new AiFailure('DAILY_AI_BUDGET_REACHED', 503);
            }
            DB::table('ai_request_budget_allocations')->insert(['request_id' => $requestId, 'bucket_id' => $bucket->id, 'reserved_usd' => $hold]);
            DB::table('ai_requests')->where('id', $requestId)->update(['credential_ref' => $credential['ref']]);
            DB::table('ai_budget_usage')->where('id', $bucket->id)->update([
                'reserved_usd' => number_format((float) $bucket->reserved_usd + (float) $hold, 9, '.', ''), 'version' => $bucket->version + 1,
            ]);
        }, 3);
    }

    /** Release only the attempted key hold after a definitively non-billable rejection. */
    public function releaseCredential(int $requestId): void
    {
        DB::transaction(function () use ($requestId): void {
            DB::table('ai_requests')->where('id', $requestId)->lockForUpdate()->first();
            $allocations = DB::table('ai_request_budget_allocations as a')->join('ai_budget_usage as b', 'b.id', '=', 'a.bucket_id')
                ->where('a.request_id', $requestId)->where('a.finalized', false)->where('b.scope', 'like', 'credential:%')->get(['a.id', 'a.bucket_id', 'a.reserved_usd']);
            foreach ($allocations as $allocation) {
                $bucket = DB::table('ai_budget_usage')->where('id', $allocation->bucket_id)->lockForUpdate()->first();
                DB::table('ai_budget_usage')->where('id', $bucket->id)->update(['reserved_usd' => number_format(max(0, (float) $bucket->reserved_usd - (float) $allocation->reserved_usd), 9, '.', ''), 'version' => $bucket->version + 1]);
                DB::table('ai_request_budget_allocations')->where('id', $allocation->id)->update(['finalized' => true, 'actual_usd' => 0]);
            }
            DB::table('ai_requests')->where('id', $requestId)->update(['credential_ref' => null]);
        }, 3);
    }

    public function finish(int $requestId, ?string $actualUsd): void
    {
        $allocations = DB::table('ai_request_budget_allocations')->where('request_id', $requestId)
            ->orderBy('bucket_id')->lockForUpdate()->get();
        foreach ($allocations as $allocation) {
            if ($allocation->finalized) {
                continue;
            }
            $bucket = DB::table('ai_budget_usage')->where('id', $allocation->bucket_id)
                ->lockForUpdate()->first();
            $actual = $actualUsd === null ? 0 : (float) $actualUsd;
            DB::table('ai_budget_usage')->where('id', $bucket->id)->update([
                'reserved_usd' => number_format(max(0, (float) $bucket->reserved_usd - (float) $allocation->reserved_usd), 9, '.', ''),
                'spent_usd' => number_format((float) $bucket->spent_usd + $actual, 9, '.', ''),
                'version' => $bucket->version + 1,
            ]);
            DB::table('ai_request_budget_allocations')->where('id', $allocation->id)->update([
                'actual_usd' => number_format($actual, 9, '.', ''), 'finalized' => true,
            ]);
        }
    }
}
