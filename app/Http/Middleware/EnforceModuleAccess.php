<?php

namespace App\Http\Middleware;

use App\Domain\Billing\Queries\CurrentMemberPlan;
use App\Domain\Billing\Queries\MemberFeatureAccess;
use App\Domain\Billing\Queries\ModuleAccess;
use Closure;
use Illuminate\Http\Request;
use Inertia\Inertia;
use Symfony\Component\HttpFoundation\Response;

final class EnforceModuleAccess
{
    public function handle(Request $request, Closure $next, string $feature): Response
    {
        abort_unless(array_key_exists($feature, ModuleAccess::baseline()) || in_array($feature, ['account_feature', 'learning_catalog', 'exam_workspace', 'exam_sample'], true), 403);
        $user = $request->user();
        if (! $user || ($user->is_admin && $request->routeIs('admin.*', 'simulators.browse', 'exams.pmp.catalog', 'exams.pmp.public'))) return $next($request);
        if ($feature === 'account_feature') {
            $feature = match ($request->route('feature')) {
                'achievements' => 'activity', 'insights' => 'insights', default => null,
            };
            if ($feature === null) return $next($request);
        }
        if ($feature === 'learning_catalog') {
            $feature = match ($request->query('tab')) {
                'my-learning' => 'learning_progress', 'certificates' => 'certificate', default => 'course_browse',
            };
        }
        if ($feature === 'profile' && $request->routeIs('profile.edit') && $request->query('tab') === 'assistant') {
            $feature = 'resume';
        }
        if ($user->onboarding_step < 3 && in_array($feature, ['profile', 'account'], true)) return $next($request);
        $published = app(ModuleAccess::class)->published();
        $plan = app(CurrentMemberPlan::class)->code($user);
        if ($published === null && is_int(ModuleAccess::column($plan)) && ! in_array($feature, ['exam_workspace', 'exam_sample', 'interview', 'activity', 'insights'], true)) return $next($request);
        $allowed = match ($feature) {
            'exam_workspace' => $request->routeIs('exams.scrum.index') ? MemberFeatureAccess::allowsExamWorkspace($plan) : MemberFeatureAccess::allowsExamSimulator($plan),
            'exam_sample' => MemberFeatureAccess::allowsExamSample($plan),
            'interview' => MemberFeatureAccess::interviewCounts($plan) !== [],
            'activity', 'insights' => ModuleAccess::enabled($plan, $feature, MemberFeatureAccess::allows($plan, 'plus')),
            default => ModuleAccess::value($plan, $feature, false),
        };
        if (is_array($allowed) ? $allowed !== [] : $allowed === true) return $next($request);

        // Only actual page routes receive the member-facing locked screen. AJAX, media,
        // downloads and mutation requests must continue returning a proper HTTP error.
        if ($request->isMethod('GET') && ! $request->expectsJson() && ! $user->is_admin && $user->status === 'active'
            && $user->onboarding_step >= 3 && $user->hasVerifiedEmail()
            && $request->routeIs('exams.pmp.index', 'exams.pmp.entry', 'exams.pmp.sample', 'exams.scrum.index', 'simulators.browse', 'exams.pmp.catalog', 'exams.pmp.public', 'interview.index', 'interview.results', 'interview.results.show', 'activity-log.index', 'learning.index', 'dashboard.learning.index', 'learning.my-learning', 'dashboard.learning.my-learning', 'learning.certificates', 'dashboard.learning.certificates', 'saved-courses.index', 'community.index', 'saved-posts.index', 'dashboard.scenarios.index', 'scenarios.index', 'pm-trends.index', 'newsroom.index', 'newsroom.show', 'newsletter.show', 'profile.edit', 'member.resume-assistant', 'account-settings.edit', 'help-center', 'dashboard.features')) {
            $title = match ($feature) {
                'exam_workspace', 'exam_browse' => 'Exam Simulator', 'exam_sample' => 'Sample practice',
                'interview' => 'Interview preparation', 'activity' => $request->route('feature') === 'achievements' ? 'Achievements' : 'Activity log', 'insights' => 'Profile insights',
                default => collect(ModuleAccess::definitions())->firstWhere('key', $feature)['name'] ?? 'Membership feature',
            };
            return Inertia::render('account/FeatureLocked', ['title' => $title,
                'sampleAvailable' => $feature === 'exam_workspace' && MemberFeatureAccess::allowsExamSample($plan) && ! $request->routeIs('exams.scrum.index'),
                'interviewResultsAvailable' => false,
            ])->toResponse($request)->setStatusCode(403);
        }
        abort(403, 'This feature is not included in your membership.');
    }
}
