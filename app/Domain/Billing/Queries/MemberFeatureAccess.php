<?php

namespace App\Domain\Billing\Queries;

use App\Domain\AI\Services\AiFeatureCatalog;

final class MemberFeatureAccess
{
    public static function allows(string $plan, string $minimum): bool
    {
        $rank = ['free' => 0, 'plus' => 1, 'pro' => 2];
        return isset($rank[$plan], $rank[$minimum]) && $rank[$plan] >= $rank[$minimum];
    }

    public static function allowsCourse(string $plan, string $tier): bool
    {
        $tier = $tier === 'paid' ? 'plus' : $tier;
        $index = array_search($tier, ['free','plus','pro'], true);
        return $index !== false && ModuleAccess::option($plan, 'course_access', $index, self::allows($plan, $tier) ? [$index] : []);
    }

    public static function interviewCounts(string $plan): array
    {
        if (! \App\Domain\Billing\Policies\FreeRelease::permits($plan, 'release_interview_ai')) return [];
        $options = ModuleAccess::value($plan, 'interview', match ($plan) { 'plus' => [0,1], 'pro' => [0,1,2], default => [] });
        return array_map(fn ($i) => [5,10,20][$i], $options);
    }

    public static function examOptions(string $plan, string $feature): array
    {
        return ModuleAccess::value($plan, $feature, match ($plan) { 'plus' => [1], 'pro' => [1,2], default => [0] });
    }

    public static function examAnalytics(string $plan): array
    {
        // Before the first publication retain the previous dashboard behavior.
        return ModuleAccess::value($plan, 'exam_analytics', self::allows($plan, 'plus') ? [1, 2] : [0]);
    }

    public static function allowsExamSimulator(string $plan): bool
    {
        return \App\Domain\Billing\Policies\FreeRelease::permits($plan, 'release_pmp')
            && self::allowsExamWorkspace($plan);
    }

    public static function allowsExamWorkspace(string $plan): bool
    {
        if (! \App\Domain\Billing\Policies\FreeRelease::permits($plan, 'release_pmp') && $plan === 'free') return false;
        return ModuleAccess::enabled($plan, 'exam_browse') && array_intersect([1,2], [...self::examOptions($plan,'exam_practice'), ...self::examOptions($plan,'exam_mock')]) !== [];
    }

    public static function allowsExamSample(string $plan): bool
    {
        if (! \App\Domain\Billing\Policies\FreeRelease::permits($plan, 'release_pmp')) return false;
        return ModuleAccess::enabled($plan, 'exam_browse') && ModuleAccess::enabled($plan, 'exam_review')
            && (in_array(0, self::examOptions($plan, 'exam_practice'), true) || in_array(0, self::examOptions($plan, 'exam_mock'), true));
    }

    public static function resumeAi(string $plan, bool $advanced = false): bool
    {
        if (! \App\Domain\Billing\Policies\FreeRelease::permits($plan, 'release_resume_ai')) return false;
        $options = ModuleAccess::value($plan, 'resume_ai', match ($plan) { 'plus' => [0], 'pro' => [0,1], default => [] });
        return ModuleAccess::enabled($plan, 'resume') && ($advanced ? in_array(1,$options,true) : $options !== []);
    }

    public static function allowsAi(string $plan, string $feature, string $configuredMinimum): bool
    {
        if (! isset(AiFeatureCatalog::FEATURES[$feature]) || AiFeatureCatalog::FEATURES[$feature]['min_plan'] === 'staff'
            || $configuredMinimum === 'staff' || ! app(MembershipCatalog::class)->recognizes($configuredMinimum)
            || (is_string(ModuleAccess::column($configuredMinimum)) && $plan !== $configuredMinimum)
            || \App\Domain\Billing\Policies\FreeRelease::deniesAi($plan, $feature)) return false;
        // The published matrix owns commercial access for explicitly mapped operations.
        // Unmapped operations retain their existing minimum-plan rules until an approved
        // criterion exists; do not infer new permissions from broad module visibility.
        $legacy = self::allows($plan, AiFeatureCatalog::FEATURES[$feature]['min_plan'] ?? 'staff') && self::allows($plan, $configuredMinimum);
        if (app(ModuleAccess::class)->published() === null) return $legacy;
        return match ($feature) {
            'pmp_explain', 'pmp_followup' => ModuleAccess::enabled($plan, 'exam_browse') && ModuleAccess::enabled($plan,'exam_review') && ModuleAccess::enabled($plan,'exam_ai', $legacy) && self::allowsExamSimulator($plan),
            AiFeatureCatalog::LESSON_ASSISTANT => ModuleAccess::enabled($plan,'lesson_ai', $legacy),
            AiFeatureCatalog::STARTING_POINT => ModuleAccess::enabled($plan, 'course_browse') && (($plan === 'free' && ModuleAccess::enabled($plan, 'release_course_starting_point', false))
                || self::explicitAi($plan, 'course_starting_ai', $legacy)),
            'ask_ai' => self::explicitAi($plan, 'general_ask_ai', $legacy),
            'interview_answer_review' => ModuleAccess::enabled($plan,'interview_feedback', $legacy) && self::interviewCounts($plan) !== [],
            'resume_analyze' => self::resumeAi($plan,true),
            'resume_rewrite' => self::resumeAi($plan),
            'daily_challenge_review' => ModuleAccess::enabled($plan,'daily', $legacy) && ModuleAccess::enabled($plan,'daily_history', $legacy),
            // Legacy paid scenario reviews must respect the published scenario
            // library entitlement and its shared discussion page gate as well.
            'scenario_review', 'scenario_comment_review' => self::explicitAi($plan, 'scenario_ai', $legacy) && ModuleAccess::enabled($plan, 'daily')
                && ModuleAccess::option($plan, 'scenario', 1),
            default => $legacy,
        };
    }

    /** Historic builtin minimums remain ceilings on previously unmapped operations. A custom
     * plan has no implicit rank and needs its own published grant, never an inherited tier. */
    private static function explicitAi(string $plan, string $key, bool $legacy): bool
    {
        $matrix = app(ModuleAccess::class)->published() ?? [];
        if (is_int(ModuleAccess::column($plan))) return $legacy && ($matrix[$key][ModuleAccess::column($plan)] ?? true);
        return ModuleAccess::enabled($plan, $key, false);
    }

    public function forPlan(string $plan): array
    {
        $paid = self::allows($plan,'plus');
        return [
            'examSimulator' => self::allowsExamSimulator($plan),
            'pmp' => self::allowsExamSimulator($plan),
            'examSample' => self::allowsExamSample($plan),
            'examBrowse' => ModuleAccess::enabled($plan, 'exam_browse'),
            'courseBrowse' => ModuleAccess::enabled($plan, 'course_browse'),
            'courseTiers' => array_values(array_filter(['free', 'plus', 'pro'], fn ($tier) => self::allowsCourse($plan, $tier))),
            'learningProgress' => ModuleAccess::enabled($plan, 'learning_progress'),
            'certificate' => ModuleAccess::enabled($plan, 'certificate'),
            'daily' => ModuleAccess::enabled($plan, 'daily'),
            'profile' => ModuleAccess::enabled($plan, 'profile'),
            'community' => ModuleAccess::enabled($plan, 'community'),
            'trends' => ModuleAccess::enabled($plan, 'trends'),
            'account' => ModuleAccess::enabled($plan, 'account'),
            'help' => ModuleAccess::enabled($plan, 'help'),
            'interviewResults' => ModuleAccess::enabled($plan, 'interview_results'),
            'resume' => ModuleAccess::enabled($plan,'resume'),
            'anonymous' => ModuleAccess::enabled($plan,'anonymous',$paid),
            'events' => ModuleAccess::enabled($plan,'event_create',$paid),
            'resumeAi' => self::resumeAi($plan),
            'interview' => self::interviewCounts($plan) !== [],
            'achievements' => ModuleAccess::enabled($plan,'activity',$paid),
            'activity' => ModuleAccess::enabled($plan,'activity',$paid),
            'insights' => ModuleAccess::enabled($plan,'insights',$paid),
            'resumeMinimum' => AiFeatureCatalog::FEATURES['resume_rewrite']['min_plan'],
        ];
    }
}
