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

    public static function deniesAi(string $plan, string $feature): bool
    {
        return self::restricts($plan) && in_array($feature, [
            'resume_analyze', 'resume_rewrite', 'interview_answer_review',
            'course_starting_point', 'pmp_explain', 'pmp_followup',
        ], true);
    }

    /** Guest/Free discovery must not advertise unavailable generation workspaces.
     * Existing paid terms, staff tools and manual resume editing are unaffected.
     * The protected old interview result/attempt routes retain their own access checks.
     */
    public static function unfinishedVisibilityRules(): array
    {
        return self::active() ? [
            ['key' => 'free-release:ai-preview', 'title' => 'AI career tools',
                'paths' => ['/ai-resume-assistant', '/interview-preparation', '/dashboard/features/interview'],
                'reason' => 'AI career generation is not available during the Free release.'],
        ] : [];
    }

    /** The simulator catalog currently redirects members into PMP and lists its public details. */
    public static function visibilityRules(): array
    {
        if (! self::active()) return [];

        return [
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
    }
}
