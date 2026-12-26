<?php

namespace App\Domain\Billing\Policies;

/**
 * Free-launch ceiling. A release owner must explicitly opt into the commercial
 * release before existing payment, signup, or plan controls can enable it.
 * Never alters a subscription, role, historical charge or administrative grant.
 */
final class FreeRelease
{
    public static function active(): bool
    {
        return config('pmwaypoint.release_stage') !== 'commercial';
    }

    public static function restricts(string $plan): bool
    {
        return $plan === 'free' && self::active();
    }

    /** Release opt-ins never change billing or create a grant of a module or credits.
     * Older snapshots and unpublished drafts fail closed. Paid member career access
     * retains the commercial permissions it already had during the Free release.
     */
    public static function permits(string $plan, string $key): bool
    {
        if (! app(\App\Domain\Billing\Queries\MembershipCatalog::class)->recognizes($plan)
            || ! in_array($key, ['release_pmp','release_resume_ai','release_interview_ai','release_course_starting_point'], true)) {
            return false;
        }
        if (! self::active()) return true;
        if ($key !== 'release_pmp' && $plan !== 'free') return true;
        return \App\Domain\Billing\Queries\ModuleAccess::enabled($plan, $key, false);
    }

    public static function deniesAi(string $plan, string $feature): bool
    {
        $gate = match ($feature) {
            'resume_analyze', 'resume_rewrite', 'resume_extract' => 'release_resume_ai',
            'interview_answer_review' => 'release_interview_ai',
            'course_starting_point' => 'release_course_starting_point',
            'pmp_explain', 'pmp_followup' => 'release_pmp',
            default => null,
        };
        return $gate !== null && ! self::permits($plan, $gate);
    }

    /** Do not expose an unlocked member workspace to guests. */
    public static function unfinishedVisibilityRules(?string $plan = null): array
    {
        if (! self::active()) return [];
        $paths = [];
        if ($plan === null || ! self::permits($plan, 'release_resume_ai')) $paths[] = '/ai-resume-assistant';
        if ($plan === null || ! self::permits($plan, 'release_interview_ai')) {
            $paths = [...$paths, '/interview-preparation', '/dashboard/features/interview'];
        }
        return $paths ? [
            ['key' => 'free-release:ai-preview', 'title' => 'AI career tools',
                'paths' => $paths, 'reason' => 'AI career generation is not available during the Free release.'],
        ] : [];
    }

    /** The simulator catalog currently redirects members into PMP and lists its public details. */
    public static function visibilityRules(?string $plan = null): array
    {
        if (! self::active()) return [];

        $rules = [
            ['key' => 'free-release:pmp', 'title' => 'PMP Exam Simulator',
                'paths' => ['/simulators', '/exam-simulator', '/exam-simulator/pmp/*', '/exams/pmp/*', '/dashboard/features/pmp'],
                'reason' => 'The PMP simulator is not available during the Free release.'],
            // Public preview controllers and the legacy member alias render ComingSoon,
            // not an actual paid simulator. Scrum/CSM has its own workflow; leave it alone.
            ['key' => 'free-release:unfinished-simulators', 'title' => 'Unreleased simulator previews',
                'paths' => ['/simulators/project', '/simulators/business-analysis', '/simulators/capm', '/simulators/pmi-acp', '/dashboard/features/simulations'],
                'reason' => 'These simulator previews are not part of the Free release.'],
            ['key' => 'free-release:checkout', 'title' => 'Paid checkout',
                'paths' => ['/how-to-purchase', '/pricing?view=checkout', '/membership?view=checkout'],
                'reason' => 'Paid checkout is not available during the Free release.'],
        ];
        return $plan !== null && self::permits($plan, 'release_pmp') ? array_slice($rules, 1) : $rules;
    }
}
