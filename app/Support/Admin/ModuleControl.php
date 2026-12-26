<?php

namespace App\Support\Admin;

use App\Models\HomePageContent;
use App\Models\User;
use App\Support\ApplicationPath;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

/**
 * Switches whole modules on or off, separately for public visitors and registered users.
 * Only this catalog can be switched. The resulting rules join PageVisibility::rules(), so routes,
 * menus, widgets and links share one decision. Membership plans (ModuleAccess) still apply on top.
 */
final class ModuleControl
{
    public const KEY = 'module_control';

    public const PUBLIC = 'public';

    public const MEMBERS = 'members';

    public const DEFAULT_MESSAGE = 'This section is currently unavailable. Please check back later.';

    public const SIGN_IN_MESSAGE = 'This section is available to registered members. Please log in or create an account to continue.';

    /**
     * pages: whole page families from PageVisibility::PAGES. paths: endpoints outside those families.
     * ai: member AI features that belong to the module. guest: whether signed-out visitors have pages to see.
     */
    public const MODULES = [
        'courses' => ['title' => 'Courses', 'description' => 'Course library, lessons, practice questions, My learning, saved courses and certificates.',
            'pages' => ['courses'], 'paths' => ['/ai/lesson-session'], 'ai' => ['lesson_ai_assistant', 'ask_ai', 'course_starting_point'], 'guest' => true],
        'exams' => ['title' => 'Exam simulators', 'description' => 'Simulator catalog, PMP and Scrum / CSM exams, results, reviews and the preview simulators.',
            'pages' => ['simulators', 'pmp', 'scrum', 'project', 'business-analysis', 'capm', 'pmi-acp'], 'paths' => [], 'ai' => ['pmp_explain', 'pmp_followup'], 'guest' => true],
        'daily_challenge' => ['title' => 'Daily Challenge', 'description' => 'Scenario library, daily scenarios, responses, discussions and saved scenarios.',
            'pages' => ['challenge'], 'paths' => [], 'ai' => ['scenario_review', 'daily_challenge_review', 'scenario_comment_review'], 'guest' => true],
        'newsroom' => ['title' => 'Newsroom', 'description' => 'Newsroom list, articles, reactions, bookmarks and comments.',
            'pages' => ['newsroom'], 'paths' => ['/insights/*', '/pm-trends/*'], 'ai' => [], 'guest' => true],
        'events' => ['title' => 'Events', 'description' => 'Event listing, event details, registration and member-hosted events.',
            'pages' => ['events'], 'paths' => [], 'ai' => [], 'guest' => true],
        'community' => ['title' => 'Community', 'description' => 'Community feed, posts, comments, reactions and saved posts, including the feed on the member home.',
            'pages' => ['community'], 'paths' => [], 'ai' => [], 'guest' => true],
        'members' => ['title' => 'Members directory', 'description' => 'Member search, public member profiles and following.',
            'pages' => ['members'], 'paths' => [], 'ai' => [], 'guest' => true],
        'resume' => ['title' => 'AI Resume Assistant', 'description' => 'Public resume assistant page and the member resume builder.',
            'pages' => ['resume-public', 'resume-member'], 'paths' => ['/ai/resume-drafts/{segment}/approve'], 'ai' => ['resume_analyze', 'resume_rewrite'], 'guest' => true],
        'explore_ai' => ['title' => 'Explore AI', 'description' => 'The overview page that introduces the AI tools.',
            'pages' => ['explore-ai'], 'paths' => [], 'ai' => [], 'guest' => true],
        'interview' => ['title' => 'Interview preparation', 'description' => 'Interview setup, practice sessions, AI feedback and results.',
            'pages' => ['interview'], 'paths' => [], 'ai' => ['interview_answer_review'], 'guest' => false],
        'achievements' => ['title' => 'Achievements', 'description' => 'Member badges and achievement progress.',
            'pages' => ['achievements'], 'paths' => [], 'ai' => [], 'guest' => false],
    ];

    /** Saved switches; page visibility owns the shared read and its cache. */
    public static function settings(): array
    {
        return PageVisibility::load()['modules'];
    }

    /** @return array{public: bool, members: bool, message: string} A module is on until it is switched off. */
    public static function state(array $settings, string $key): array
    {
        return [
            'public' => ($settings[$key]['public'] ?? true) !== false,
            'members' => ($settings[$key]['members'] ?? true) !== false,
            'message' => trim((string) ($settings[$key]['message'] ?? '')),
        ];
    }

    /** For admin editors, which read the saved record itself and never the cached copy used by public requests. */
    public static function editor(): array
    {
        $saved = HomePageContent::query()->useWritePdo()->where('key', self::KEY)->first();
        $modules = [];
        foreach (self::MODULES as $key => $module) {
            $modules[] = ['key' => $key, 'title' => $module['title'], 'description' => $module['description'],
                'guest' => $module['guest'], ...self::state($saved?->content ?? [], $key)];
        }

        return ['modules' => $modules, 'version' => (int) ($saved?->revision ?? 0), 'record' => $saved];
    }

    /** Validation for the `modules` input, shared by every screen that can switch a module. */
    public static function validation(string $presence = 'required'): array
    {
        return [
            'modules' => [$presence, 'array:'.implode(',', array_keys(self::MODULES))],
            'modules.*' => ['required', 'array:public,members,message'],
            'modules.*.public' => ['required', 'boolean'],
            'modules.*.members' => ['required', 'boolean'],
            'modules.*.message' => ['nullable', 'string', 'max:300'],
        ];
    }

    /** Saves the given modules and keeps the others. Callers clear the PageVisibility cache after the commit. */
    public static function save(array $modules, int $version, User $user): void
    {
        DB::transaction(function () use ($modules, $version, $user): void {
            // Ensure a stable row exists before locking, including simultaneous first saves.
            HomePageContent::query()->insertOrIgnore(['key' => self::KEY, 'content' => '{}', 'revision' => 0, 'created_at' => now(), 'updated_at' => now()]);
            $record = HomePageContent::query()->where('key', self::KEY)->lockForUpdate()->firstOrFail();
            if ((int) $record->revision !== $version) {
                throw ValidationException::withMessages(['version' => 'Another administrator updated these settings. Reload before saving.']);
            }
            $settings = $record->content ?? [];
            foreach ($modules as $key => $value) {
                $settings[$key] = ['public' => (bool) $value['public'], 'members' => (bool) $value['members'], 'message' => trim($value['message'] ?? '')];
            }
            $record->forceFill(['content' => $settings, 'revision' => (int) $record->revision + 1, 'updated_by' => $user->getKey()])->save();
        }, 3);
    }

    /** The module that owns a page, directly or through its parent page. */
    public static function forPage(string $page): ?string
    {
        for ($current = $page; $current !== null; $current = PageVisibility::PARENTS[$current] ?? null) {
            foreach (self::MODULES as $key => $module) {
                if (in_array($current, $module['pages'], true)) {
                    return $key;
                }
            }
        }

        return null;
    }

    /** @return list<string> */
    public static function paths(string $key): array
    {
        // When legacy Insights is retired, keep its existing redirects/404s instead
        // of intercepting those routes. When enabled, both publication stores are
        // governed by the same Newsroom visibility control (not Profile insights).
        $paths = $key === 'newsroom' && ! config('insights.enabled') ? [] : self::MODULES[$key]['paths'];
        foreach (self::MODULES[$key]['pages'] as $page) {
            array_push($paths, ...PageVisibility::PAGES[$page][2]);
        }

        return array_values(array_unique($paths));
    }

    /** Rules in the PageVisibility format for one audience. */
    public static function disabled(array $settings, string $audience): array
    {
        $rules = [];
        foreach (self::MODULES as $key => $module) {
            $state = self::state($settings, $key);
            // A module without public pages has one switch, which also hides its links from visitors.
            $enabled = $module['guest'] ? $state[$audience] : $state[self::MEMBERS];
            if ($enabled) {
                continue;
            }
            $signIn = $audience === self::PUBLIC && $state[self::MEMBERS];
            $rules[] = ['key' => 'module:'.$key, 'title' => $module['title'], 'paths' => self::paths($key),
                'reason' => $state['message'] ?: ($signIn ? self::SIGN_IN_MESSAGE : self::DEFAULT_MESSAGE), 'signIn' => $signIn];
        }

        return $rules;
    }

    /** Every signed-in account, staff included, browses the site as a registered user. */
    public static function rules(): array
    {
        $signedIn = app()->bound('request') && request()->user() !== null;

        return self::disabled(self::settings(), $signedIn ? self::MEMBERS : self::PUBLIC);
    }

    /** For background work addressed to a member, where there is no signed-in request. */
    public static function availableToMembers(string $path): bool
    {
        $parts = parse_url($path) ?: [];
        parse_str($parts['query'] ?? '', $query);

        return PageVisibility::blocked(self::disabled(self::settings(), self::MEMBERS),
            ApplicationPath::canonical($parts['path'] ?? '/'), $query) === null;
    }

    /** Shared AI endpoints serve several modules, so their URL alone cannot decide. */
    public static function allowsAi(string $feature): bool
    {
        // Private résumé import uses a separately metered direct-call feature,
        // not a gateway catalog entry, but follows the same module switch.
        if ($feature === 'resume_extract') $feature = 'resume_rewrite';
        $snapshot = PageVisibility::load();
        foreach (self::MODULES as $key => $module) {
            if (in_array($feature, $module['ai'], true)) {
                if (! self::state($snapshot['modules'], $key)['members']) return false;
                break;
            }
        }
        // Shared AI request URLs are not themselves hidden with a page. Respect
        // the owner's broad workspace visibility when handling direct endpoints.
        $workspace = match ($feature) {
            'pmp_explain', 'pmp_followup' => '/exams/pmp',
            'resume_analyze', 'resume_rewrite' => '/dashboard/resume-assistant',
            'interview_answer_review' => '/interview-preparation',
            'course_starting_point', 'lesson_ai_assistant', 'ask_ai' => '/dashboard/learning',
            'daily_challenge_review', 'scenario_review', 'scenario_comment_review' => '/dashboard/daily-challenge',
            default => null,
        };
        return $workspace === null || PageVisibility::blocked(PageVisibility::disabled($snapshot['settings']), $workspace) === null;
    }
}
