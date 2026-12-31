<?php

namespace App\Domain\Growth;

use App\Domain\Billing\Queries\CurrentMemberPlan;
use App\Domain\Billing\Queries\MemberFeatureAccess;
use App\Domain\Billing\Queries\ModuleAccess;
use App\Models\Post;
use App\Models\User;
use App\Services\Learning\CourseLessonProgress;
use App\Support\Admin\PageVisibility;
use App\Domain\DailyChallenge\Services\GrowthChallengeRead;
use App\Domain\Trends\TrendReports;
use Carbon\CarbonImmutable;
use Illuminate\Database\Query\Builder;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

/** Owner-only projections. No generated/demo rows, private answers or model feedback in shared responses. */
final class GrowthWorkspace
{
    public function allowed(User $user): array
    {
        $plan = app(CurrentMemberPlan::class)->code($user);
        $section = static fn (string $feature, string $url) => ModuleAccess::enabled($plan, $feature) && PageVisibility::available($url);
        $challenge = $section('daily', '/dashboard/daily-challenge') && PageVisibility::available('/dashboard/daily-challenge/example');
        $news = config('newsletter.enabled') && $section('trends', '/newsroom') && PageVisibility::available('/newsroom/example');
        $community = $section('community', '/community') && PageVisibility::available('/posts/1');

        return [
            'challenge' => $challenge, 'news' => $news, 'community' => $community,
            'scores' => $challenge && ModuleAccess::enabled($plan, 'daily_history'),
            'activity' => PageVisibility::available('/activity-log') && ModuleAccess::enabled($plan, 'activity', MemberFeatureAccess::allows($plan, 'plus')),
            'profile' => $section('profile', '/settings/profile'),
            'milestones' => PageVisibility::available('/dashboard/features/achievements') && ModuleAccess::enabled($plan, 'activity', MemberFeatureAccess::allows($plan, 'plus')),
            'challengeSaved' => $challenge && PageVisibility::blocked(PageVisibility::rules(), '/dashboard/daily-challenge', ['tab' => 'saved']) === null,
            'postSaved' => $community && PageVisibility::available('/saved-posts'),
            'insightSaved' => $section('trends', '/insights') && PageVisibility::available('/insights/example'),
            'resumeBuilder' => $section('resume', '/dashboard/resume-assistant'),
            'interviewPrep' => MemberFeatureAccess::interviewCounts($plan) !== [] && PageVisibility::available('/interview-preparation'),
            'aiUsage' => PageVisibility::available('/membership'),
            'myLearning' => $section('learning_progress', '/dashboard/learning/my-learning'),
            'savedCourses' => $section('course_browse', '/saved-courses'),
        ];
    }

    private function answers(int $id): Builder
    {
        return DB::table('scenario_responses as r')->join('scenarios as s', 's.id', '=', 'r.scenario_id')
            ->where('r.user_id', $id)->whereNull('r.deleted_at')->whereNull('r.parent_id')->where('r.is_question', false)
            ->whereIn('s.status', ['published', 'closed'])->where('s.published_at', '<=', now());
    }

    private function issues(): Builder
    {
        return DB::table('newsletter_issues as n')->where('n.status', 'published')->where('n.published_at', '<=', now());
    }

    private function eventSources(int $id, array $a, bool $saved): array
    {
        $sources = [];
        if ($a['challenge'] && (! $saved || $a['challengeSaved'])) {
            $q = $saved
                ? DB::table('scenario_reactions as b')->join('scenarios as s', 's.id', '=', 'b.scenario_id')->where('b.user_id', $id)->where('b.type', 'save')->whereIn('s.status', ['published', 'closed'])->where('s.published_at', '<=', now())
                : $this->answers($id);
            $sources['challenge'] = $q->groupBy('s.id', 's.slug', 's.title', 's.summary')->selectRaw("s.id, 'challenge' AS kind, s.slug AS handle, s.title, s.summary AS detail, MAX(s.cover_image_path) AS media, MAX(CAST(s.topics AS TEXT)) AS topic, MAX(s.difficulty) AS level, MAX(s.minutes) AS minutes, MAX(".($saved ? 'b' : 'r').'.created_at) AS occurred_at');
        }
        if ($a['news']) {
            $q = $this->issues()->join($saved ? 'newsletter_bookmarks as b' : 'member_growth_article_reads as b', $saved ? 'b.article_id' : 'b.issue_id', '=', 'n.id')->where('b.user_id', $id);
            $sources['news'] = $q->selectRaw("n.id, 'news' AS kind, n.slug AS handle, n.title, n.summary AS detail, CASE WHEN n.cover_path IS NOT NULL AND n.cover_status='ready' THEN 'ready' ELSE NULL END AS media, n.category AS topic, NULL AS level, NULL AS minutes, ".($saved ? 'b.created_at' : 'b.first_read_at').' AS occurred_at');
        }
        if ($a['community'] && (! $saved || $a['postSaved'])) {
            $q = Post::query()->forFeed($saved ? 'saved' : 'all', $id)->where('posts.published_at', '<=', now())->toBase();
            if ($saved) {
                $q->join('post_saves as b', function ($join) use ($id) {
                    $join->on('b.post_id', '=', 'posts.id')->where('b.user_id', $id);
                });
            } else {
                $q->where('posts.author_id', $id);
            }
            $sources['community'] = $q->selectRaw("posts.id, 'community' AS kind, CAST(posts.id AS TEXT) AS handle, posts.title, SUBSTR(posts.body,1,240) AS detail, posts.image_path AS media, posts.topic, NULL AS level, NULL AS minutes, ".($saved ? 'b.created_at' : 'posts.published_at').' AS occurred_at');
        }

        // The navbar's Saved content holds everything a member can bookmark, not only posts.
        if ($saved && $a['insightSaved']) {
            $sources['insight'] = TrendReports::published()->join('trend_bookmarks as b', 'b.article_id', '=', 'trend_articles.id')->where('b.user_id', $id)
                ->selectRaw("trend_articles.id, 'insight' AS kind, trend_articles.slug AS handle, trend_articles.title, trend_articles.summary AS detail, NULL AS media, trend_articles.category AS topic, NULL AS level, NULL AS minutes, b.created_at AS occurred_at");
        }
        if ($saved && $a['savedCourses']) {
            $sources['course'] = DB::table('learning_demo_course_saves as b')->join('learning_courses as c', 'c.slug', '=', 'b.course_slug')
                ->where('b.user_id', $id)->where('c.is_published', true)->whereNull('c.deleted_at')
                ->selectRaw("c.id, 'course' AS kind, c.slug AS handle, c.title, c.summary AS detail, NULL AS media, c.category AS topic, c.level, c.minutes, b.created_at AS occurred_at");
            $sources['path'] = DB::table('learning_path_saves as b')->join('learning_paths as c', 'c.id', '=', 'b.learning_path_id')
                ->where('b.user_id', $id)->where('c.is_published', true)
                ->selectRaw("c.id, 'path' AS kind, c.slug AS handle, c.title, c.summary AS detail, NULL AS media, NULL AS topic, c.level, NULL AS minutes, b.created_at AS occurred_at");
        }

        return $sources;
    }

    /** Only public application media routes; never send internal storage paths or arbitrary remote URLs. */
    private static function media(object $row): ?string
    {
        if (! $row->media) {
            return null;
        }
        if ($row->kind === 'news') {
            return '/newsroom/'.rawurlencode($row->handle).'/cover';
        }
        if ($row->kind === 'challenge' && preg_match('~\Adaily-challenges/([0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}\.webp)\z~i', $row->media, $match)) {
            return '/scenarios/'.(int) $row->id.'/cover/'.$match[1];
        }
        if ($row->kind === 'community') {
            $name = '[A-Za-z0-9_-]+\.(?:jpe?g|png|webp)';
            if (preg_match('~\A(?:/post-media/|/?(?:storage/)?post-images/)('.$name.')\z~i', $row->media, $match)) {
                return '/post-media/'.$match[1];
            }
            if (preg_match('~\A/posts/'.(int) $row->id.'/media/('.$name.')\z~i', $row->media, $match)) {
                return '/posts/'.(int) $row->id.'/media/'.$match[1];
            }
        }

        return null;
    }

    private function stream(array $sources, ?string $kind, int $per, int $page = 1, ?string $after = null, bool $saved = false): array
    {
        // Learning paths are listed under Courses.
        $queries = $kind ? array_intersect_key($sources, array_flip($kind === 'course' ? ['course', 'path'] : [$kind])) : $sources;
        if (! $queries) {
            return ['items' => [], 'hasMore' => false];
        }
        $union = clone array_shift($queries);
        foreach ($queries as $q) {
            $union->unionAll(clone $q);
        }
        $rows = DB::query()->fromSub($union, 'growth_items')
            ->when($after, fn ($q) => $q->where('occurred_at', '>', $after))
            ->orderByDesc('occurred_at')->orderBy('kind')->orderByDesc('id')
            ->offset(($page - 1) * $per)->limit($per + 1)->get();

        return [
            'items' => $rows->take($per)->map(fn ($r) => [
                'id' => $r->kind.':'.$r->id, 'kind' => $r->kind, 'title' => $r->title ?: Str::limit((string) $r->detail, 90),
                'media' => self::media($r), 'detail' => Str::limit((string) $r->detail, 200), 'date' => $r->occurred_at,
                ...($saved ? ['topic' => $r->kind === 'challenge' ? (json_decode($r->topic ?? '[]', true)[0] ?? null) : $r->topic, 'level' => $r->level, 'minutes' => $r->minutes] : []),
                'href' => match ($r->kind) {
                    'challenge' => '/dashboard/daily-challenge/', 'news' => '/newsroom/', 'insight' => '/insights/',
                    'course' => '/dashboard/learning/courses/', 'path' => '/learning/', default => '/posts/'
                }.rawurlencode($r->handle),
            ])->values()->all(), 'hasMore' => $rows->count() > $per,
        ];
    }

    public function view(User $user, array $options): array
    {
        $id = (int) $user->id;
        $a = $this->allowed($user);
        $tab = $options['growth'] ?? 'overview';
        $period = $options['period'] ?? 'week';
        $kind = $options['kind'] ?? null;
        $page = (int) ($options['page'] ?? 1);
        $today = CarbonImmutable::today(config('app.timezone'));
        $data = ['tab' => $tab, 'allowed' => $a, 'period' => $period, 'kind' => $kind, 'page' => $page, 'today' => $today->toDateString()];
        if (($tab === 'activity' && ! $a['activity']) || ($tab === 'milestones' && ! $a['milestones']) || ($tab === 'progress' && ! $a['challenge'])) {
            return $data + ['locked' => true];
        }
        $events = $this->eventSources($id, $a, false);
        $saved = $this->eventSources($id, $a, true);
        if ($tab === 'saved') {
            return $data + ['stream' => $this->stream($saved, $kind, 12, $page, saved: true)];
        }
        if ($tab === 'progress') {
            return $data + $this->progress($id, $a, $period, $today, $page);
        }
        $cutoff = $a['activity'] ? DB::table('member_activity_visibility')->where('user_id', $id)->value('hidden_before') : null;
        if ($tab === 'activity') {
            return $data + ['stream' => $this->stream($events, $kind, 20, $page, $cutoff)];
        }
        $counts = [];
        foreach ($events as $k => $q) {
            $counts[$k] = DB::query()->fromSub(clone $q, 'events_count')->count();
        }
        $milestones = [];
        if ($a['milestones']) {
            $counts['habitDays'] = DB::table('member_growth_habits')->where('user_id', $id)->distinct()->count('day');
            foreach (DB::table('growth_milestone_definitions')->where('enabled', true)->orderBy('position')->get(['code', 'name', 'criteria']) as $definition) {
                $criteria = json_decode($definition->criteria, true) ?: [];
                // Unknown, inactive or malformed metrics never produce an award.
                $earned = $criteria !== [];
                foreach ($criteria as $metric => $min) {
                    if (! isset($counts[$metric]) || ! is_int($min) || $min < 1 || $counts[$metric] < $min) {
                        $earned = false;
                    }
                }
                $milestones[] = ['code' => $definition->code, 'name' => $definition->name, 'earned' => $earned];
            }
        }
        if ($tab === 'milestones') {
            return $data + ['milestones' => $milestones];
        }
        $savedCount = 0;
        foreach ($saved as $q) {
            $savedCount += DB::query()->fromSub(clone $q, 'saved_count')->count();
        }
        $avg = $a['scores'] ? $this->answers($id)->avg('r.ai_score') : null;
        // The calendar follows the Daily Challenge day and shows the same months.
        $calendarToday = CarbonImmutable::today('Asia/Dhaka');
        $start = $calendarToday->startOfMonth()->subMonths(GrowthChallengeRead::PAST_MONTHS);
        $end = $calendarToday->startOfMonth()->addMonth();
        $days = DB::table('member_growth_habits')->where('user_id', $id)->whereBetween('day', [$start->toDateString(), $end->subDay()->toDateString()])->get(['day', 'habit']);
        $checked = $days->where('day', $today->toDateString())->pluck('habit')->values()->all();
        $week = [];
        $challengeByDay = $a['challenge'] ? DB::table('scenarios')->whereIn('status', ['published', 'closed'])->where('published_at', '<=', now())->whereBetween('daily_slot', [$start->toDateString(), $end->subDay()->toDateString()])->orderByDesc('published_at')->orderByDesc('id')->get(['daily_slot', 'slug', 'status', 'expires_at'])->unique('daily_slot')->keyBy('daily_slot') : collect();
        for ($d = $start; $d->lt($end); $d = $d->addDay()) {
            $date = $d->toDateString();
            $s = $challengeByDay->get($date);
            $week[] = ['day' => $d->format('D'), 'date' => $date, 'number' => $d->day, 'today' => $date === $calendarToday->toDateString(), 'done' => $days->contains('day', $date), 'href' => $s ? '/dashboard/daily-challenge/'.rawurlencode($s->slug) : null,
                'closed' => $s !== null && ($s->status === 'closed' || ($s->expires_at !== null && CarbonImmutable::parse($s->expires_at, 'UTC')->isPast()))];
        }
        $todayChallenge = $challengeByDay->get($calendarToday->toDateString());
        $latest = $a['news'] ? $this->issues()->orderByDesc('published_at')->orderByDesc('id')->value('slug') : null;
        $continue = null;
        if ($a['myLearning']) {
            $catalog = app(CourseLessonProgress::class)->enrolledCourses($user, app(CurrentMemberPlan::class)->code($user), includeNextLesson: true);
            foreach ($catalog as $course) {
                if (! $course['eligible'] || $course['completed'] >= $course['total']) {
                    continue;
                }
                $href = '/dashboard/learning/courses/'.rawurlencode($course['slug']).'/lessons/'.$course['next'];
                if (PageVisibility::available($href)) {
                    $continue = ['title' => $course['title'], 'href' => $href, 'percent' => $course['percent'],
                        'completed' => $course['completed'], 'total' => $course['total'], 'lesson' => $course['nextLesson'], 'reason' => $course['reason']];
                    break;
                }
            }
        }

        return $data + ['completed' => $counts['challenge'] ?? null, 'read' => $counts['news'] ?? null, 'savedCount' => $savedCount,
            'average' => $avg === null ? null : round((float) $avg, 1), 'habits' => $checked, 'week' => $week, 'continueCourse' => $continue,
            'suggestions' => array_filter(['challenge' => $a['challenge'] ? ($todayChallenge ? '/dashboard/daily-challenge/'.rawurlencode($todayChallenge->slug) : '/dashboard/daily-challenge') : null, 'news' => $a['news'] ? ($latest ? '/newsroom/'.rawurlencode($latest) : '/newsroom') : null, 'community' => $a['community'] ? '/community' : null]),
            'stream' => $a['activity'] ? $this->stream($events, null, 5, 1, $cutoff) : null, 'milestones' => $a['milestones'] ? $milestones : []];
    }

    private function progress(int $id, array $a, string $period, CarbonImmutable $today, int $page): array
    {
        $base = $this->answers($id);
        $end = $today->addDay();
        $start = match ($period) {
            'month' => $today->subDays(29), 'all' => CarbonImmutable::parse((clone $base)->min('r.created_at') ?? $today)->startOfDay(),default => $today->startOfWeek(0)
        };
        $bucketSize = max(1, (int) ceil($start->diffInDays($end) / 7));
        $buckets = [];
        $q = clone $base;
        for ($i = 0; $i < 7; $i++) {
            $left = $start->addDays($i * $bucketSize);
            if ($period !== 'week' && $left->gte($end)) {
                break;
            }
            $right = $left->addDays($bucketSize);
            $buckets[] = ['label' => $left->format('j M'), 'value' => null];
            if ($a['scores']) {
                $q->selectRaw("AVG(CASE WHEN r.created_at >= ? AND r.created_at < ? THEN r.ai_score END) AS score_$i", [$left, $right]);
            }
        }
        if ($a['scores']) {
            $values = $q->where('r.created_at', '>=', $start)->first();
            foreach ($buckets as $i => &$bucket) {
                $score = $values?->{'score_'.$i};
                $bucket['value'] = $score === null ? null : round((float) $score, 1);
            }unset($bucket);
        }
        $json = DB::getDriverName() === 'pgsql' ? 'LATERAL json_array_elements_text(s.topics) AS topic(value)' : 'json_each(s.topics) AS topic';
        $skills = (clone $base)->crossJoin(DB::raw($json))->selectRaw('topic.value AS name, COUNT(DISTINCT s.id) AS total')->where('r.created_at', '>=', $start)->groupBy('topic.value')->orderByDesc('total')->orderBy('name')->limit(5)->get();
        $history = $a['scores'] ? (clone $base)->select('s.slug', 's.title', 'r.ai_score AS score', 'r.ai_review_status AS status')->where('r.created_at', '>=', $start)->orderByDesc('r.created_at')->orderByDesc('r.id')->offset(($page - 1) * 20)->limit(21)->get() : collect();

        return ['buckets' => $buckets, 'skills' => $skills, 'evaluations' => $history->take(20)->values(), 'hasMore' => $history->count() > 20];
    }
}
