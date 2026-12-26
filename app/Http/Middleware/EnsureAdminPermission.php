<?php

namespace App\Http\Middleware;

use App\Models\AiCourseDraft;
use App\Models\CommunityEvent;
use App\Models\LearningCourse;
use App\Support\Admin\StaffAccess;
use App\Support\ApplicationPath;
use Closure;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Symfony\Component\HttpFoundation\Response;

final class EnsureAdminPermission
{
    public function handle(Request $request, Closure $next): Response
    {
        $user = $request->user();
        if (StaffAccess::unrestricted($user)) {
            return $next($request);
        }
        $name = $request->route()?->getName();
        if ($name === 'admin.logout') {
            return $next($request);
        }
        if ($name === 'admin.dashboard' && ! StaffAccess::allows($user, 'dashboard.view')) {
            $links = StaffAccess::navigation($user);
            if ($links) {
                return redirect(ApplicationPath::url($links[0]['href']));
            }
            abort(403, 'No administrative modules are assigned.');
        }
        $permission = config('admin-access.routes', [])[$name ?? ''] ?? null;
        abort_unless($permission, 403);
        [$module, $action] = explode('.', $permission, 2);
        $can = fn (string $key): bool => StaffAccess::allows($user, $key);
        abort_unless($can($module.'.view'), 403);
        // Mixed create/edit endpoint: the actual target, not the HTTP verb, determines access.
        // Report removal is a real existing Delete operation, including legacy decision aliases.
        if ($name === 'admin.post-reports.update' && in_array($request->input('decision'), ['approve_report', 'reject', 'delete'], true)) {
            $action = 'delete';
        }
        if ($name === 'admin.achievements.save' && ! $request->route('badge')) {
            $action = 'create';
        }
        $course = $module === 'courses' ? $request->route('course') : null;
        $event = $module === 'events' ? $request->route('event') : null;
        $ownerTarget = $course ?? $event;
        // AI course drafts use the same "edit own" rule as course rows: owners may edit their own drafts.
        $aiDraft = $module === 'courses' && str_starts_with((string) $name, 'admin.ai-courses.') ? $request->route('draft') : null;
        $ownerScoped = $action === 'edit_all' && ($ownerTarget !== null || $aiDraft !== null) && in_array($module, ['courses', 'events'], true);
        abort_unless($can($module.'.'.$action) || ($ownerScoped && $can($module.'.edit_own')) || ($name === 'admin.staff-access.users.update' && $can('staff.assign')), 403);

        if ($request->allFiles() && in_array('upload', StaffAccess::modules()[$module]['actions'] ?? [], true)) {
            abort_unless($can($module.'.upload'), 403);
        }
        if ($module === 'staff' && $action === 'create') {
            abort_unless($can('staff.assign'), 403);
        }
        if ($module === 'courses') {
            if (in_array($name, ['admin.learning-courses.import.store', 'admin.learning-courses.import.drafts'], true)) {
                abort_unless($can('courses.create'), 403);
            }
            if ($action === 'upload' && $course !== null) {
                abort_unless($can('courses.edit_all') || $can('courses.edit_own'), 403);
            }
            if ($action === 'export' && ! $request->isMethodSafe()) {
                abort(403);
            }
            if (! $can('courses.publish') && in_array($action, ['create', 'edit_all', 'upload'], true)) {
                $payload = $request->input('course_payload');
                $decoded = is_string($payload) && strlen($payload) <= 12000000 ? json_decode($payload, true, 64) : null;
                $child = $request->route('question') ?? $request->route('resource');
                $unchanged = is_object($child) && isset($child->is_published) && (bool) $child->is_published === $request->boolean('is_published');
                abort_if(($request->boolean('is_published') && ! $unchanged) || ($child && is_object($child) && ! $unchanged) || $request->boolean('publish_all') || $request->boolean('finalize') || (is_array($decoded) && ! empty($decoded['is_published'])), 403);
            }
        }
        // Some existing operations can trigger publication indirectly (AI automatic schedules,
        // workbook statuses, and mixed editor forms). These must not bypass Publish access.
        $publishes = match ($name) {
            'admin.trend-reports.store', 'admin.trend-reports.update' => $request->input('status') === 'published' || $request->boolean('listed'),
            'admin.achievements.save' => $request->input('publishStatus') === 'active',
            'admin.pmp-questions.store', 'admin.pmp-questions.update' => $request->boolean('is_active') || $request->input('review_status') === 'Approved',
            'admin.pmp-questions.import',
            'admin.ai.daily-challenge.update', 'admin.ai.daily-challenge.workspace.settings', 'admin.ai.daily-challenge.generate', 'admin.ai.daily-challenge.workspace.create', 'admin.ai.daily-challenge.workspace.retry', 'admin.ai.daily-challenge.workspace.assign', 'admin.ai.daily-challenge.workspace.cover',
            'admin.ai.career-trends.generate', 'admin.ai.career-trends.retry', 'admin.ai.career-trends.update', 'admin.ai.career-trends.cover',
            'admin.ai.editorial.scenarios', 'admin.ai.editorial.trends' => true,
            default => false,
        };
        if ($publishes) {
            abort_unless($can($module.'.publish'), 403);
        }
        // Guided credential setup creates and activates credentials in one operation.
        if ($name === 'admin.ai.workspace.connect.finish') {
            abort_unless($can('ai_workspace.create') && $can('ai_workspace.link'), 403);
        }
        if ($name === 'admin.ai.workspace.credentials.test-and-activate') {
            abort_unless($can('ai_workspace.manage'), 403);
        }
        if ($name === 'admin.ai.workspace.environment.rotate' || $name === 'admin.ai.workspace.credentials.rotate') {
            abort_unless($can('ai_workspace.edit_all'), 403);
        }
        if ($aiDraft !== null && $action === 'edit_all' && ! $can('courses.edit_all')) {
            $draft = $aiDraft instanceof AiCourseDraft ? $aiDraft : AiCourseDraft::query()->findOrFail($aiDraft);
            abort_unless($can('courses.edit_own') && $draft->created_by !== null && (int) $draft->created_by === (int) $user->id, 403);
        }
        if ($ownerTarget !== null && ($action === 'edit_all' || ($module === 'courses' && $action === 'upload'))) {
            $model = $module === 'courses' ? LearningCourse::class : CommunityEvent::class;
            $parameter = $module === 'courses' ? 'course' : 'event';
            $id = is_object($ownerTarget) ? $ownerTarget->getKey() : $ownerTarget;
            $check = function ($record) use ($module, $can, $user): void {
                $owner = $module === 'courses' ? $record->created_by : $record->creator_id;
                abort_unless($can($module.'.edit_all') || ($can($module.'.edit_own') && $owner !== null && (int) $owner === (int) $user->id), 403);
                if ($module === 'courses') {
                    abort_if($record->is_published && ! $can('courses.publish'), 403, 'Only draft courses can be edited.');
                }
                if ($module === 'events') {
                    abort_if($record->status === 'published' && ! $can('events.publish'), 403, 'Published events require publication permission.');
                }
            };
            if (! $request->isMethodSafe()) {
                return DB::transaction(function () use ($model, $id, $check, $request, $parameter, $next): Response {
                    $locked = $model::query()->whereKey($id)->lockForUpdate()->firstOrFail();
                    $check($locked);
                    $request->route()->setParameter($parameter, $locked);

                    return $next($request);
                });
            }
            $check(is_object($ownerTarget) ? $ownerTarget : $model::query()->whereKey($id)->firstOrFail());
        }

        return $next($request);
    }
}
