<?php

namespace App\Console\Commands;

use App\Domain\Billing\Policies\FreeRelease;
use App\Domain\Billing\Queries\MemberFeatureAccess;
use App\Support\Admin\ModuleControl;
use App\Support\Admin\PageVisibility;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\DB;
use Throwable;

/** Read-only acceptance inventory. Explicit reviewed input, no content/identity export. */
final class AuditAccessCleanup extends Command
{
    protected $signature = 'release:audit-access-cleanup {--manifest= : Absolute private path to approved JSON} {--template : Print an unapproved template only}';
    protected $description = 'Read-only Free launch access and exact approved cleanup-target checks; no deletes, cache flushes or external HTTP.';

    private const GUEST = ['/', '/daily-challenge', '/newsroom', '/community', '/members', '/learning', '/events', '/discover-pm', '/about', '/contact', '/pricing', '/explore-ai', '/ai-resume-assistant', '/simulators', '/simulators/project', '/simulators/business-analysis', '/simulators/capm', '/simulators/pmi-acp', '/simulators/scrum', '/how-to-purchase'];
    private const FREE = [...self::GUEST, '/dashboard', '/settings/profile', '/dashboard/resume-assistant', '/dashboard/learning', '/interview-preparation', '/dashboard/features/simulations', '/exams/pmp', '/membership', '/help-center'];
    private const CAPABILITIES = ['examSimulator', 'pmp', 'examSample', 'examBrowse', 'courseBrowse', 'courseTiers', 'learningProgress', 'certificate', 'daily', 'profile', 'community', 'trends', 'account', 'help', 'interviewResults', 'resume', 'anonymous', 'events', 'resumeAi', 'interview', 'achievements', 'activity', 'insights'];

    public function handle(): int
    {
        if ($this->option('template')) {
            $this->line(json_encode([
                'approved_by' => null, 'approved_at' => null, 'complete_review_confirmed' => false,
                'guest_visibility' => array_fill_keys(self::GUEST, null),
                'free_visibility' => array_fill_keys(self::FREE, null),
                'free_capabilities' => array_fill_keys(self::CAPABILITIES, null),
                'courses' => array_fill(0, 3, ['id' => null, 'slug' => null, 'enrollments_before' => null]),
                'post_ids' => [], 'post_targets_reviewed' => false,
                'previous_generations' => ['courses' => null, 'posts' => null],
            ], JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES | JSON_THROW_ON_ERROR));
            return self::SUCCESS;
        }
        $file = $this->option('manifest');
        try {
            if (!is_string($file) || !str_starts_with($file, DIRECTORY_SEPARATOR) || !is_file($file) || !is_readable($file) || filesize($file) > 262144) {
                throw new \InvalidArgumentException('Provide a private approved JSON manifest; use --template to prepare one.');
            }
            $manifest = json_decode(file_get_contents($file), true, 32, JSON_THROW_ON_ERROR);
            $this->validateManifest($manifest);
        } catch (Throwable) {
            $this->error('Missing, malformed, incomplete or unconfirmed approval manifest. No data checks performed.');
            return self::FAILURE;
        }

        try {
            $results = $this->inspect($manifest);
        } catch (Throwable) {
            // Database errors may contain sensitive connection details or input values.
            $this->error('Inventory could not be verified. Review deployment migrations and read-only database access privately.');
            return self::FAILURE;
        }
        // No source IDs, slugs, account data, content, paths, or approval metadata.
        $this->line(json_encode($results, JSON_PRETTY_PRINT | JSON_THROW_ON_ERROR));
        return !in_array(false, $results['checks'], true) ? self::SUCCESS : self::FAILURE;
    }

    private function validateManifest(mixed $m): void
    {
        if (!is_array($m) || !is_string($m['approved_by'] ?? null) || trim($m['approved_by']) === ''
            || !is_string($m['approved_at'] ?? null) || !preg_match('/^\d{4}-\d{2}-\d{2}$/D', $m['approved_at'])
            || ($m['complete_review_confirmed'] ?? false) !== true || ($m['post_targets_reviewed'] ?? false) !== true) {
            throw new \InvalidArgumentException();
        }
        foreach (['guest_visibility'=>self::GUEST,'free_visibility'=>self::FREE,'free_capabilities'=>self::CAPABILITIES] as $key=>$expected) {
            $this->checkMap($m[$key] ?? null,$expected);
        }
        if (!is_array($m['courses'] ?? null) || !array_is_list($m['courses']) || count($m['courses']) !== 3) throw new \InvalidArgumentException();
        $ids=[]; $slugs=[];
        foreach ($m['courses'] as $course) {
            if (!is_array($course) || !is_int($course['id'] ?? null) || $course['id'] < 1
                || !is_string($course['slug'] ?? null) || !preg_match('/^[a-zA-Z0-9_-]{1,100}$/D', $course['slug'])
                || !is_int($course['enrollments_before'] ?? null) || $course['enrollments_before'] < 0) throw new \InvalidArgumentException();
            $ids[]=$course['id']; $slugs[]=$course['slug'];
        }
        if (count(array_unique($ids))!==3 || count(array_unique($slugs))!==3) throw new \InvalidArgumentException();
        if (!is_array($m['post_ids'] ?? null) || !array_is_list($m['post_ids']) || count($m['post_ids'])>1000) throw new \InvalidArgumentException();
        foreach ($m['post_ids'] as $id) if (!is_int($id) || $id<1) throw new \InvalidArgumentException();
        if (count(array_unique($m['post_ids']))!==count($m['post_ids'])) throw new \InvalidArgumentException();
        foreach (['courses','posts'] as $scope) {
            if (!is_string($m['previous_generations'][$scope] ?? null) || !preg_match('/^[A-Za-z0-9-]+:\d+$/D',$m['previous_generations'][$scope])) throw new \InvalidArgumentException();
        }
    }

    private function checkMap(mixed $actual,array $expected): void
    {
        if (!is_array($actual) || count($actual)!==count($expected) || array_diff($expected,array_keys($actual))) throw new \InvalidArgumentException();
        foreach ($actual as $k=>$value) {
            if ($k === 'courseTiers') {
                if (!is_array($value) || !array_is_list($value) || array_diff($value,['free','plus','pro']) || count($value)!==count(array_unique($value))) throw new \InvalidArgumentException();
                continue;
            }
            if (!is_bool($value)) throw new \InvalidArgumentException();
        }
    }

    private function inspect(array $m): array
    {
        $records = DB::table('home_page_contents')->useWritePdo()->whereIn('key',[ModuleControl::KEY,PageVisibility::KEY])->pluck('content','key');
        $modules = json_decode($records[ModuleControl::KEY] ?? '{}',true,512,JSON_THROW_ON_ERROR);
        $pages = json_decode($records[PageVisibility::KEY] ?? '{}',true,512,JSON_THROW_ON_ERROR);
        $visibilityMatches = [];
        foreach (['guest'=>ModuleControl::PUBLIC, 'free'=>ModuleControl::MEMBERS] as $audience=>$scope) {
            $plan = $audience === 'free' ? 'free' : null;
            $rules = [...FreeRelease::visibilityRules($plan), ...FreeRelease::unfinishedVisibilityRules($plan), ...ModuleControl::disabled($modules,$scope), ...PageVisibility::disabled($pages)];
            $expected=$m[$audience.'_visibility']; $match=0;
            foreach ($expected as $path=>$allowed) {
                $actual=PageVisibility::blocked($rules,$path)===null && ($path !== '/newsroom' || config('newsletter.enabled'));
                $match+=(int)($actual===$allowed);
            }
            $visibilityMatches[$audience] = ['matched'=>$match,'required'=>count($expected)];
        }

        $capabilities=app(MemberFeatureAccess::class)->forPlan('free');
        $capabilityMatches=0;
        foreach ($m['free_capabilities'] as $key=>$expected) {
            $actual=$capabilities[$key]??null;
            if ($key==='courseTiers' && is_array($actual)) { sort($actual); sort($expected); }
            $capabilityMatches+=(int)($actual===$expected);
        }
        $coursesArchived=0; $enrollmentsRetained=0; $coursesVisible=0;
        foreach ($m['courses'] as $target) {
            $row=DB::table('learning_courses')->useWritePdo()->where('id',$target['id'])->where('slug',$target['slug'])->first(['id','deleted_at','is_published']);
            $coursesArchived+=(int)($row!==null && $row->deleted_at!==null && !$row->is_published);
            $coursesVisible+=(int)DB::table('learning_courses')->useWritePdo()->where('slug',$target['slug'])->whereNull('deleted_at')->where('is_published',true)->exists();
            $enrollmentsRetained+=(int)($row!==null && DB::table('learning_demo_course_enrollments')->useWritePdo()->where('course_slug',$target['slug'])->count()===$target['enrollments_before']);
        }
        $postsArchived=DB::table('posts')->useWritePdo()->whereIn('id',$m['post_ids'])->whereNotNull('deleted_at')->count();
        $postsVisible=DB::table('posts')->useWritePdo()->whereIn('id',$m['post_ids'])->whereNull('deleted_at')->count();
        $generationRows=DB::table('homepage_cache_generations')->useWritePdo()->whereIn('scope',['courses','posts'])->get()->keyBy('scope');
        $advanced=[];
        foreach (['courses','posts'] as $scope) {
            $current=$generationRows[$scope]??null;
            [$epoch,$version]=explode(':',$m['previous_generations'][$scope],2);
            $advanced[$scope]=$current!==null && $current->epoch===$epoch && (int)$current->version>(int)$version;
        }
        $checks=[
            'free_release_active'=>FreeRelease::active(),
            'guest_visibility'=>$visibilityMatches['guest']['matched']===$visibilityMatches['guest']['required'],
            'free_visibility'=>$visibilityMatches['free']['matched']===$visibilityMatches['free']['required'],
            'free_capabilities'=>$capabilityMatches===count(self::CAPABILITIES),
            'three_courses_archived_and_not_republished'=>$coursesArchived===3&&$coursesVisible===0,
            'three_approved_course_enrollment_counts_retained'=>$enrollmentsRetained===3,
            'approved_posts_archived'=>$postsArchived===count($m['post_ids'])&&$postsVisible===0,
            'relevant_generations_changed'=>$advanced['courses'] && ($advanced['posts']||count($m['post_ids'])===0),
        ];
        return ['checks'=>$checks, 'visibility_counts'=>$visibilityMatches, 'capability_matches'=>$capabilityMatches,
            'courses'=>['archived'=>$coursesArchived,'visible'=>$coursesVisible,'enrollment_counts_retained'=>$enrollmentsRetained],
            'posts'=>['required'=>count($m['post_ids']),'archived'=>$postsArchived,'not_archived'=>$postsVisible],
            'generations_changed'=>$advanced,
            'limitation'=>'Database and configured visibility only. Complete signed owner approval, direct URL/browser/cache checks and before/after genuine-record evidence separately.'];
    }
}
