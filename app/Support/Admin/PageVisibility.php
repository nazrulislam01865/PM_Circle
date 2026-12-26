<?php

namespace App\Support\Admin;

use App\Models\HomePageContent;
use App\Support\RequestMemo;
use Illuminate\Support\Facades\Cache;

/** Page-family availability. Only this allowlist can be disabled; never accept arbitrary routes. */
final class PageVisibility
{
    public const KEY = 'page_visibility';
    public const CACHE_KEY = 'pmwaypoint:page-visibility:v2';
    public const DEFAULT_REASON = 'The administrator has temporarily disabled this page. Please try again later.';

    /** A trailing /* includes the base and all descendants. Query rules match an individual tab. */
    public const PAGES = [
        'home' => ['Public & company', 'Homepage', ['/']],
        'discover' => ['Public & company', 'Discover Project Management', ['/discover-pm']],
        'about' => ['Public & company', 'About us', ['/about']],
        'contact' => ['Public & company', 'Public support form (guest intake)', ['/contact']],
        'pricing' => ['Public & company', 'Compare plans', ['/pricing']],
        'purchase-guide' => ['Public & company', 'How to purchase', ['/how-to-purchase']],
        'explore-ai' => ['AI & career', 'Explore AI', ['/explore-ai']],
        'resume-public' => ['AI & career', 'AI Resume Assistant (public)', ['/ai-resume-assistant']],
        'resume-member' => ['AI & career', 'AI Resume Assistant (member)', ['/dashboard/resume-assistant/*', '/dashboard/features/resume', '/settings/profile?tab=assistant']],
        'interview' => ['AI & career', 'Interview preparation (entire workspace)', ['/interview-preparation/*', '/dashboard/features/interview']],
        'interview-practice' => ['AI & career', 'Interview practice session', ['/interview-preparation/sessions/{id}/*', '/interview-preparation/start']],
        'interview-results' => ['AI & career', 'Interview results and history', ['/interview-preparation/results/*']],
        'career' => ['Career tools', 'Career tools preview', ['/dashboard/features/career']],
        'newsroom' => ['Newsroom & events', 'Newsroom (all pages)', ['/newsroom/*', '/newsletter/*']],
        'newsroom-details' => ['Newsroom & events', 'Newsroom article details', ['/newsroom/{segment}/*', '/newsletter/{segment}/*']],
        'events' => ['Newsroom & events', 'Events (all pages)', ['/events/*']],
        'event-details' => ['Newsroom & events', 'Event details and registration', ['/events/{event}', '/events/{event}/register', '/events/{event}/comments']],
        'event-create' => ['Newsroom & events', 'Create event', ['/events/create']],
        'event-registrants' => ['Newsroom & events', 'Hosted event registrants', ['/events/host/{id}/registrants/*']],
        'community' => ['Community', 'Community feed and discussions (all pages)', ['/community/*', '/posts/*', '/dashboard?view=community', '/saved-posts', '/dashboard/features/saved']],
        'post-details' => ['Community', 'Post and discussion details', ['/posts/{id}/*']],
        'saved-posts' => ['Community', 'Saved posts', ['/saved-posts', '/dashboard/features/saved']],
        'members' => ['Community', 'Members and public profiles (all pages)', ['/members/*', '/dashboard/features/public-profile']],
        'member-profile' => ['Community', 'Public member profile', ['/members/{id}/*', '/dashboard/features/public-profile']],
        'challenge' => ['Daily Challenge', 'Scenario library (all pages)', ['/daily-challenge/*', '/scenarios/*', '/dashboard/daily-challenge/*']],
        'challenge-details' => ['Daily Challenge', 'Scenario and discussion details', ['/scenarios/{segment}/*', '/dashboard/daily-challenge/{segment}/*']],
        'challenge-saved' => ['Daily Challenge', 'Saved scenarios', ['/daily-challenge?tab=saved', '/dashboard/daily-challenge?tab=saved']],
        'challenge-participation' => ['Daily Challenge', 'My participation', ['/daily-challenge?tab=mine', '/dashboard/daily-challenge?tab=mine']],
        'courses' => ['Learning', 'Browse courses (entire learning workspace)', ['/learning/*', '/dashboard/learning/*', '/saved-courses']],
        'course-details' => ['Learning', 'Course details', ['/learning/courses/{segment}', '/dashboard/learning/courses/{segment}']],
        'course-lesson' => ['Learning', 'Course lesson and reading workspace', ['/learning/courses/{segment}/lessons/{id}/*', '/dashboard/learning/courses/{segment}/lessons/{id}/*']],
        'course-practice' => ['Learning', 'Course practice questions', ['/learning/courses/{segment}/practice/*']],
        'course-practice-results' => ['Learning', 'Course practice results', ['/learning/courses/{segment}/practice/{id}/result']],
        'course-resources' => ['Learning', 'Course resource viewer', ['/learning/courses/{segment}/resources/{id}']],
        'my-learning' => ['Learning', 'My learning', ['/learning/my-learning', '/dashboard/learning/my-learning', '/learning?tab=my-learning', '/dashboard/learning?tab=my-learning']],
        'certificates' => ['Learning', 'Certificates (all pages)', ['/learning/certificates/*', '/dashboard/learning/certificates/*', '/learning?tab=certificates', '/dashboard/learning?tab=certificates']],
        'certificate-details' => ['Learning', 'Certificate details', ['/learning/certificates/{segment}', '/dashboard/learning/certificates/{segment}']],
        'saved-courses' => ['Learning', 'Saved courses', ['/saved-courses']],
        'learning-paths' => ['Learning', 'Legacy learning paths and skills check', ['/learning/skills-check', '/learning/starting-point-result', '/dashboard/learning?tab=paths', '/dashboard/learning?tab=practice', '/dashboard/learning?tab=exams', '/learning/{path}', '/learning/{path}/modules/{id}/activities/{id}/*']],
        'learning-path-details' => ['Learning', 'Learning path details', ['/learning/{path}']],
        'learning-activity' => ['Learning', 'Learning path activity', ['/learning/{path}/modules/{id}/activities/{id}/*']],
        'skills-check' => ['Learning', 'Skills check', ['/learning/skills-check']],
        'starting-point-result' => ['Learning', 'Starting point results (legacy)', ['/learning/starting-point-result']],
        'simulators' => ['Exams & simulators', 'Exam simulator catalog', ['/simulators', '/exam-simulator', '/exam-simulator/pmp']],
        'pmp' => ['Exams & simulators', 'PMP Exam Simulator (all pages)', ['/exam-simulator/pmp', '/exam-simulator/pmp/details', '/exams/pmp/*', '/dashboard/features/pmp']],
        'pmp-public-details' => ['Exams & simulators', 'PMP public details and sample questions', ['/exam-simulator/pmp/details']],
        'pmp-practice' => ['Exams & simulators', 'PMP exam attempt', ['/exams/pmp/attempts/{id}', '/exams/pmp/attempts/{id}/answer', '/exams/pmp/attempts/{id}/submit', '/exams/pmp/attempts/{id}/questions/*', '/exams/pmp/start', '/exams/pmp/start-options']],
        'pmp-result' => ['Exams & simulators', 'PMP exam result', ['/exams/pmp/attempts/{id}/result']],
        'pmp-review' => ['Exams & simulators', 'PMP question review', ['/exams/pmp/attempts/{id}/review']],
        'scrum' => ['Exams & simulators', 'Scrum / CSM Exam Simulator (all pages)', ['/simulators/scrum/*', '/exams/scrum/*', '/dashboard/features/scrum']],
        'scrum-public' => ['Exams & simulators', 'Scrum / CSM public preview', ['/simulators/scrum']],
        'scrum-member' => ['Exams & simulators', 'Scrum / CSM member workspace', ['/exams/scrum/*', '/dashboard/features/scrum']],
        'project' => ['Exams & simulators', 'Project Simulator', ['/simulators/project', '/dashboard/features/simulations']],
        'business-analysis' => ['Exams & simulators', 'Business Analysis Exam Simulator', ['/simulators/business-analysis']],
        'capm' => ['Exams & simulators', 'CAPM Exam Simulator', ['/simulators/capm']],
        'pmi-acp' => ['Exams & simulators', 'PMI-ACP Exam Simulator', ['/simulators/pmi-acp']],
        'dashboard' => ['Member workspace', 'Member home', ['/dashboard']],
        'achievements' => ['Member workspace', 'Achievements', ['/dashboard/features/achievements']],
        'insights' => ['Member workspace', 'Profile insights', ['/dashboard/features/insights']],
        'activity' => ['Member workspace', 'Activity log', ['/activity-log/*']],
        'notifications' => ['Member workspace', 'Notifications page', ['/dashboard/features/notifications']],
        'profile-imports' => ['Member workspace', 'Resume & imports (profile tab)', ['/settings/profile?tab=imports', '/settings/profile/import/*']],
        'help' => ['Help & support', 'Help Centre (all pages)', ['/help-center/*']],
        'help-guides' => ['Help & support', 'Member help guides', ['/help-center/guides']],
        'help-contact' => ['Help & support', 'Contact support', ['/help-center/contact']],
        'help-requests' => ['Help & support', 'My support requests', ['/help-center/requests']],
        'help-request-detail' => ['Help & support', 'Support request details', ['/help-center/requests/{id}/*']],
    ];

    /** Existing broad switches remain authoritative over their child screens. */
    public const PARENTS = [
        'interview-practice' => 'interview', 'interview-results' => 'interview',
        'newsroom-details' => 'newsroom', 'event-details' => 'events', 'event-create' => 'events', 'event-registrants' => 'events',
        'post-details' => 'community', 'saved-posts' => 'community', 'member-profile' => 'members',
        'challenge-details' => 'challenge', 'challenge-participation' => 'challenge', 'challenge-saved' => 'challenge',
        'course-details' => 'courses', 'course-lesson' => 'courses', 'course-practice' => 'courses', 'course-practice-results' => 'course-practice',
        'course-resources' => 'courses', 'my-learning' => 'courses', 'certificates' => 'courses', 'certificate-details' => 'certificates',
        'saved-courses' => 'courses', 'learning-paths' => 'courses', 'learning-path-details' => 'learning-paths', 'learning-activity' => 'learning-paths',
        'skills-check' => 'learning-paths', 'starting-point-result' => 'learning-paths',
        'pmp-public-details' => 'pmp', 'pmp-practice' => 'pmp', 'pmp-result' => 'pmp', 'pmp-review' => 'pmp',
        'scrum-public' => 'scrum', 'scrum-member' => 'scrum',
        'help-guides' => 'help', 'help-contact' => 'help', 'help-requests' => 'help', 'help-request-detail' => 'help',
    ];

    /** Listed for discoverability, but not writable through the visibility endpoint. */
    public const PROTECTED = [
        'terms' => ['Legal & essential', 'Terms and Conditions', ['/terms'], 'Required policy access'],
        'privacy' => ['Legal & essential', 'Privacy Policy', ['/privacy'], 'Required policy access'],
        'refund' => ['Legal & essential', 'Refund Policy', ['/refund-policy'], 'Required policy access'],
        'login' => ['Authentication & onboarding', 'Log in', ['/login'], 'Required for account access'],
        'register' => ['Authentication & onboarding', 'Register / join', ['/register', '/join/step/1'], 'Required for registration'],
        'join-profile' => ['Authentication & onboarding', 'Registration profile step', ['/join/step/2', '/join/mobile'], 'Required for onboarding'],
        'join-plan' => ['Authentication & onboarding', 'Registration plan step', ['/join/step/3', '/join/complete'], 'Required for onboarding'],
        'verify-email' => ['Authentication & onboarding', 'Email verification', ['/email/verify', '/email/verify/{id}/{segment}'], 'Required for account verification'],
        'forgot-password' => ['Authentication & onboarding', 'Forgot password', ['/forgot-password'], 'Required for account recovery'],
        'reset-password' => ['Authentication & onboarding', 'Reset password', ['/reset-password/{segment}'], 'Required for account recovery'],
        'confirm-password' => ['Authentication & onboarding', 'Confirm password', ['/user/confirm-password'], 'Required for security'],
        'two-factor' => ['Authentication & onboarding', 'Two-factor authentication', ['/two-factor-challenge'], 'Required for security'],
        'profile-overview' => ['Account & billing', 'My profile / overview', ['/settings/profile', '/settings/profile?tab=overview'], 'Required for profile access'],
        'profile-edit' => ['Account & billing', 'Edit profile', ['/settings/profile?tab=edit'], 'Required for profile management'],
        'profile-privacy' => ['Account & billing', 'Profile privacy', ['/settings/profile?tab=privacy'], 'Required for privacy controls'],
        'account-settings' => ['Account & billing', 'Account settings', ['/settings', '/settings/account'], 'Required for account management'],
        'security-settings' => ['Account & billing', 'Security settings', ['/settings/security'], 'Required for security'],
        'appearance' => ['Account & billing', 'Appearance settings', ['/settings/appearance'], 'Required account settings'],
        'plan-usage' => ['Account & billing', 'Plan & usage', ['/membership'], 'Required for subscription management'],
        'manage-plan' => ['Account & billing', 'Manage membership plans', ['/membership?view=plans'], 'Required for subscription management'],
        'payment-history' => ['Account & billing', 'Payment history', ['/settings/account/payments'], 'Required for payment records'],
        'payment-order' => ['Account & billing', 'Payment order details', ['/billing/orders/{segment}', '/billing/ai-orders/{segment}'], 'Required for payment completion'],
        'contact-confirm' => ['Legal & essential', 'Contact confirmation', ['/contact/confirm/{segment}'], 'Required to complete existing contact requests'],
    ];

    public const UNAVAILABLE = [
        'career-jobs' => ['AI & career', 'Careers / job listings', ['/careers'], 'Routes are currently disabled in the project'],
        'career-job-detail' => ['AI & career', 'Career job details', ['/careers/{segment}'], 'Routes are currently disabled in the project'],
    ];

    public static function load(): array
    {
        $read = static function (): array {
            // Module switches are read with page settings, so both stay one query and one cache entry.
            $records = HomePageContent::query()->useWritePdo()->whereIn('key', [self::KEY, ModuleControl::KEY])
                ->get(['key', 'content', 'revision'])->keyBy('key');
            $record = $records->get(self::KEY);

            return ['settings' => $record?->content ?? [], 'version' => (int) ($record?->revision ?? 0),
                'modules' => $records->get(ModuleControl::KEY)?->content ?? []];
        };
        // Security decisions are never made from Redis in Phase 3. One live primary
        // read is shared by middleware, controller and Inertia for this request.
        return RequestMemo::remember(self::CACHE_KEY.':settings', fn () =>
            (\App\Support\Home\PublicHomepageCache::enabled() || config('homepage-cache.live_visibility')) ? $read() : Cache::remember(self::CACHE_KEY, 300, $read));
    }

    public static function clearCache(): void
    {
        RequestMemo::forget(self::CACHE_KEY);
        RequestMemo::forget(self::CACHE_KEY.':settings');
        \App\Support\Home\PublicHomepageCache::forgetLegacy(self::CACHE_KEY);
    }

    public static function disabled(array $settings): array
    {
        $rules = [];
        foreach (self::PAGES as $key => [$group, $title, $paths]) {
            if (($settings[$key]['enabled'] ?? true) === false) {
                $rules[] = ['key' => $key, 'title' => $title, 'paths' => $paths, 'reason' => ($settings[$key]['reason'] ?? '') ?: self::DEFAULT_REASON];
            }
        }

        return $rules;
    }

    /** Match decoded path segments exactly; query strings do not bypass availability. */
    public static function matches(string $rule, string $path, array $query = []): bool
    {
        [$base, $condition] = array_pad(explode('?', $rule, 2), 2, null);
        $path = rtrim($path, '/') ?: '/';
        $descendants = str_ends_with($base, '/*');
        if ($descendants) {
            $base = substr($base, 0, -2);
        }
        if (str_contains($base, '{')) {
            $parts = explode('/', $base);
            $expression = implode('/', array_map(static fn (string $part): string => match ($part) {
                '{id}' => '[0-9]+',
                '{segment}' => '[^/]+',
                '{event}' => '(?!(?:create)(?:/|$))[^/]+',
                '{path}' => '(?!(?:courses|my-learning|certificates|skills-check|starting-point-result|editor-media)(?:/|$))[^/]+',
                default => preg_quote($part, '~'),
            }, $parts));
            if (preg_match('~^'.$expression.($descendants ? '(?:/.*)?' : '').'$~D', $path) !== 1) {
                return false;
            }
        } elseif ($path !== $base && ! ($descendants && str_starts_with($path, $base.'/'))) {
            return false;
        }
        if ($condition === null) {
            return true;
        }
        [$key, $value] = explode('=', $condition, 2);
        return ($query[$key] ?? null) === $value;
    }

    public static function blocked(array $rules, string $path, array $query = []): ?array
    {
        foreach ($rules as $rule) {
            foreach ($rule['paths'] as $pattern) {
                if (self::matches($pattern, $path, $query)) {
                    return $rule;
                }
            }
        }
        return null;
    }

    public static function rules(): array
    {
        if (! app()->bound('request')) {
            return self::active();
        }
        $request = request();
        if (! $request->attributes->has(self::CACHE_KEY)) {
            $request->attributes->set(self::CACHE_KEY, self::active());
        }
        return $request->attributes->get(self::CACHE_KEY);
    }

    /** Switched-off modules come first, so their message wins over an individually hidden page. */
    private static function active(bool $publicVisitor = false): array
    {
        $user = ! $publicVisitor && app()->bound('request') ? request()->user() : null;
        $plan = \App\Domain\Billing\Policies\FreeRelease::active() && $user && ! StaffAccess::active($user) ? app(\App\Domain\Billing\Queries\CurrentMemberPlan::class)->code($user) : null;
        $unfinished = $user && StaffAccess::active($user) ? [] : \App\Domain\Billing\Policies\FreeRelease::unfinishedVisibilityRules($plan);
        $modules = $publicVisitor ? ModuleControl::disabled(ModuleControl::settings(), ModuleControl::PUBLIC) : ModuleControl::rules();
        return [...\App\Domain\Billing\Policies\FreeRelease::visibilityRules($plan), ...$unfinished, ...$modules, ...self::disabled(self::load()['settings'])];
    }

    /** Availability of a canonical directory path for a recipient without a session. */
    public static function publicPathAvailable(string $path): bool
    {
        return self::blocked(self::active(true), $path) === null;
    }

    public static function available(string $path): bool
    {
        $parts = parse_url($path);
        parse_str($parts['query'] ?? '', $query);
        return self::blocked(self::rules(), $parts['path'] ?? '/', $query) === null;
    }
}
