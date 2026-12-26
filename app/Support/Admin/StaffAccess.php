<?php

namespace App\Support\Admin;

use App\Models\AdminRole;
use App\Models\User;

final class StaffAccess
{
    public static function active(?User $user): bool
    {
        return $user?->is_admin === true && $user->status === 'active' && $user->email_verified_at !== null;
    }

    public static function unrestricted(?User $user): bool
    {
        return self::active($user) && ($user->admin_role_id === null || $user->adminRole?->is_system === true);
    }

    public static function permissions(?User $user): array
    {
        if (! self::active($user) || self::unrestricted($user)) {
            return [];
        }

        return $user->adminRole?->permissions ?? [];
    }

    public static function allows(?User $user, string $permission): bool
    {
        if (self::unrestricted($user)) {
            return true;
        }

        return in_array($permission, self::permissions($user), true);
    }

    public static function modules(): array
    {
        return config('admin-access.modules', []);
    }

    /**
     * Matrix presentation is a lossless grouping of real route permissions.
     * A grouped action expands to its supported grants, not to unrelated actions.
     * Keep legacy partial grants intact until an administrator explicitly changes them.
     */
    public static function matrixModules(): array
    {
        $modules = self::modules();
        $groups = config('admin-access.matrix_groups', []);
        $membership = [];
        foreach ($groups as $key => $group) {
            foreach ($group['modules'] as $module) {
                $membership[$module] = $key;
            }
        }
        $rows = [];
        foreach ($modules as $key => $module) {
            // Hidden, not revoked: a role's saved Insights grants stay in its record.
            if ($key === 'insights' && ! config('insights.enabled')) {
                continue;
            }
            $rowKey = $membership[$key] ?? $key;
            $group = $groups[$rowKey] ?? null;
            if (! isset($rows[$rowKey])) {
                $rows[$rowKey] = [
                    'label' => $group['label'] ?? $module['label'],
                    'group' => $group['group'] ?? $module['group'],
                    'sections' => [],
                    'grants' => [],
                ];
            }
            $rows[$rowKey]['sections'][] = $module['label'];
            foreach ($module['actions'] as $action) {
                $rows[$rowKey]['grants'][$action][] = $key.'.'.$action;
            }
        }

        return $rows;
    }

    public static function assignable(): array
    {
        $keys = [];
        foreach (self::modules() as $module => $definition) {
            foreach ($definition['actions'] as $action) {
                $keys[] = $module.'.'.$action;
            }
        }

        return $keys;
    }

    public static function level(?User $user): int
    {
        return self::unrestricted($user) ? 100 : (int) ($user?->adminRole?->level ?? 0);
    }

    public static function mayGrant(?User $user, array $permissions): bool
    {
        return self::unrestricted($user) || (self::active($user) && ! array_diff($permissions, self::permissions($user)));
    }

    /** System Admin is immutable. Delegation is strictly down the hierarchy. */
    public static function mayAdminister(?User $user, AdminRole $role): bool
    {
        return ! $role->is_system && self::active($user)
            && self::level($user) > $role->level && self::mayGrant($user, $role->permissions);
    }

    public static function mayAssign(?User $user, AdminRole $role): bool
    {
        return $role->is_system ? self::unrestricted($user) : self::mayAdminister($user, $role);
    }

    /** Member-only management tools must not provide an alternative path to staff accounts. */
    public static function mayAccessMemberAccount(?User $actor, User $target): bool
    {
        return self::active($actor) && (self::unrestricted($actor) || ! $target->is_admin);
    }

    public static function navigation(?User $user): array
    {
        $links = [];
        foreach (self::modules() as $key => $module) {
            if ($key === 'insights' && ! config('insights.enabled')) {
                continue;
            }
            if ($module['href'] && self::allows($user, $key.'.view')) {
                $links[] = ['title' => $module['label'], 'href' => $module['href'], 'group' => $module['group']];
            }
        }
        if (self::allows($user, 'membership.view')) {
            $links[] = ['title' => 'Membership overview', 'href' => '/admin/membership-overview', 'group' => 'Billing'];
            $links[] = ['title' => 'Plans & pricing', 'href' => '/admin/membership-validity?view=plans', 'group' => 'Billing'];
        }
        if (self::allows($user, 'courses.view')) {
            foreach (['/admin/learning/ai-courses/all' => ['All Courses', 'courses.view'], '/admin/learning/ai-courses/create' => ['Create Course', 'courses.create'],
                '/admin/learning/ai-courses/review' => ['Review Queue', 'courses.view'], '/admin/learning/ai-courses/releases' => ['Published & Versions', 'courses.view'],
                '/admin/learning/ai-courses/analytics' => ['Course Analytics', 'courses.view']] as $href => [$title, $permission]) {
                if (self::allows($user, $permission)) {
                    $links[] = ['title' => $title, 'href' => $href, 'group' => 'Learning'];
                }
            }
        }
        if (self::allows($user, 'courses.upload') && self::allows($user, 'courses.create')) {
            $links[] = ['title' => 'Bulk import', 'href' => '/admin/learning/courses/import', 'group' => 'Learning'];
        }
        if (self::allows($user, 'courses.manage')) {
            foreach (['/admin/learning/courses/catalog-settings' => 'Browse Courses settings', '/admin/ai/course-assistant-settings' => 'Course AI settings'] as $href => $title) {
                $links[] = ['title' => $title, 'href' => $href, 'group' => 'Learning'];
            }
        }
        if (self::allows($user, 'pmp_bank.manage')) {
            foreach (['/admin/exam-simulator/pmp' => 'PMP public page', '/admin/ai/pmp-settings' => 'PMP AI settings'] as $href => $title) {
                $links[] = ['title' => $title, 'href' => $href, 'group' => 'Learning'];
            }
        }
        if (self::allows($user, 'visibility.view')) {
            $links[] = ['title' => 'Module control', 'href' => '/admin/module-control', 'group' => 'Website'];
        }
        if (self::allows($user, 'legal.view')) {
            $links[] = ['title' => 'Privacy policy', 'href' => '/admin/legal/privacy', 'group' => 'Website'];
        }
        if (self::allows($user, 'public_pages.view')) {
            foreach (PublicPageContent::editorPages() as $page) {
                if (in_array($page, ['about', 'trends'], true) || ($page === 'insights' && ! config('insights.enabled'))) {
                    continue;
                }
                $title = PublicPageContent::SECTION_PAGES[$page]['title'] ?? ucfirst(str_replace('-', ' ', $page));
                $links[] = ['title' => $title, 'href' => '/admin/public-pages/'.$page, 'group' => 'Website'];
            }
        }
        if (config('insights.enabled') && self::allows($user, 'insights.view')) {
            foreach (['/admin/ai/insights' => 'Insights setup', '/admin/insight-reports/subscribers' => 'Insights subscribers', '/admin/insight-reports/comment-reports' => 'Reported insight comments'] as $href => $title) {
                $links[] = ['title' => $title, 'href' => $href, 'group' => 'Editorial'];
            }
        }
        if (self::allows($user, 'ai_usage.view') && (self::allows($user, 'ai_usage.manage') || self::allows($user, 'ai_usage.assign')
            || (self::allows($user, 'ai_credits.view') && self::allows($user, 'ai_credits.assign')))) {
            $links[] = ['title' => 'AI request allowances', 'href' => '/admin/ai/usage-management?tab=requests', 'group' => 'AI'];
        }
        if (self::allows($user, 'ai_workspace.view')) {
            foreach (['providers', 'keys', 'models', 'features', 'budget', 'usage', 'health', 'audit', 'resume-assistant', 'interview-assistant'] as $section) {
                $links[] = ['title' => 'AI '.ucfirst(str_replace('-', ' ', $section)), 'href' => '/admin/ai/workspace/'.$section, 'group' => 'AI'];
            }
        }

        return $links;
    }

    public static function shared(?User $user): ?array
    {
        if (! self::active($user)) {
            return null;
        }

        return [
            'unrestricted' => self::unrestricted($user),
            'level' => self::level($user),
            'permissions' => self::permissions($user),
            'navigation' => self::navigation($user),
        ];
    }
}
