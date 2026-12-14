<?php

namespace App\Http\Controllers\Scenario;

use App\Http\Controllers\Controller;
use App\Domain\DailyChallenge\Jobs\QueueDailyChallengeReview;
use App\Domain\DailyChallenge\Services\DailyChallengeSettings;
use App\Domain\Community\Services\PostCheckPolicy;
use Throwable;
use App\Models\Scenario;
use App\Models\ScenarioResponse;
use App\Support\Community\ReactionIconCatalog;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Validation\Rule;
use Inertia\Inertia;
use Inertia\Response;

class ScenarioController extends Controller
{
    /** Public, paginated scenario library. Topics are calculated in one grouped query. */
    public function index(Request $request): Response|RedirectResponse
    {
        $filters = $request->validate([
            'tab' => ['nullable', 'in:library,open,discussed,mine,saved'],
            'search' => ['nullable', 'string', 'max:80'],
            'topic' => ['nullable', 'string', 'max:100'],
            'status' => ['nullable', 'in:all,open,closed'],
            'time' => ['nullable', 'in:all,30d,3m,year'],
            'sort' => ['nullable', 'in:latest,oldest,discussed'],
            'page' => ['nullable', 'integer', 'min:1'],
        ]);

        $tab = $filters['tab'] ?? 'library';
        $status = $filters['status'] ?? 'all';
        $time = $filters['time'] ?? 'all';
        $sort = $filters['sort'] ?? 'latest';
        $search = trim($filters['search'] ?? '');
        $topic = $filters['topic'] ?? '';
        $viewerId = $request->user()?->id;
        $reactionTypes = ReactionIconCatalog::allTypes();

        $query = Scenario::query()->whereIn('status', ['published', 'closed'])
            ->whereNotNull('published_at')->where('published_at', '<=', now())
            ->select(['id', 'slug', 'title', 'summary', 'topics', 'status', 'published_at', 'expires_at', 'daily_slot', 'cover_image_path'])
            ->withCount([
                'responses as responses_count' => fn ($q) => $q->whereNull('parent_id'),
                'reactions as reactions_count' => fn ($q) => $q->whereIn('type', $reactionTypes),
            ])
            ->when($search !== '', fn ($q) => $q->where(fn ($inner) => $inner
                ->whereRaw('LOWER(title) LIKE ?', ['%'.mb_strtolower($search).'%'])
                ->orWhereRaw('LOWER(summary) LIKE ?', ['%'.mb_strtolower($search).'%'])))
            ->when($topic !== '', fn ($q) => $q->whereJsonContains('topics', $topic))
            ->when($tab === 'open' || $status === 'open', fn ($q) => $q->where('status', 'published')
                ->where(fn ($expiry) => $expiry->whereNull('expires_at')->orWhere('expires_at', '>', now())))
            ->when($status === 'closed', fn ($q) => $q->where(fn ($closed) => $closed
                ->where('status', 'closed')->orWhere(fn ($expired) => $expired
                    ->whereNotNull('expires_at')->where('expires_at', '<=', now()))))
            ->when($tab === 'mine', function ($q) use ($viewerId) {
                $q->when($viewerId, fn ($items) => $items->whereHas('responses', fn ($responses) => $responses->where('user_id', $viewerId)->where(fn ($branch) => $branch->whereNull('parent_id')->orWhereHas('parent'))),
                    fn ($items) => $items->whereRaw('1 = 0'));
            })
            ->when($tab === 'saved', fn ($q) => $q->when($viewerId,
                fn ($items) => $items->whereHas('reactions', fn ($reactions) => $reactions->where('user_id', $viewerId)->where('type', 'save')),
                fn ($items) => $items->whereRaw('1 = 0')))
            ->when($time === '30d', fn ($q) => $q->where('published_at', '>=', now()->subDays(30)))
            ->when($time === '3m', fn ($q) => $q->where('published_at', '>=', now()->subMonths(3)))
            ->when($time === 'year', fn ($q) => $q->where('published_at', '>=', now()->startOfYear()));

        if ($viewerId) {
            $query->addSelect([
                'viewer_reaction' => DB::table('scenario_reactions')->select('type')
                    ->whereColumn('scenario_id', 'scenarios.id')->where('user_id', $viewerId)
                    ->whereIn('type', $reactionTypes)->orderByDesc('id')->limit(1),
            ])->withExists([
                'reactions as viewer_bookmarked' => fn ($q) => $q->where('user_id', $viewerId)->where('type', 'save'),
            ]);
        }

        $scenarios = ($tab === 'discussed' || $sort === 'discussed'
            ? $query->orderByDesc('responses_count')->orderByDesc('published_at')
            : ($sort === 'oldest' ? $query->orderBy('published_at') : $query->orderByDesc('published_at')))
            ->orderByDesc('id')->paginate(10)->withQueryString();

        // Removing the final saved item on a later page must not strand the viewer.
        if ($tab === 'saved' && $scenarios->currentPage() > $scenarios->lastPage()) {
            return redirect()->to($request->fullUrlWithQuery(['page' => $scenarios->lastPage()]));
        }

        // JSON arrays are expanded by the database, not loaded into PHP or queried per row.
        $topicSource = DB::getDriverName() === 'pgsql'
            ? 'LATERAL json_array_elements_text(s.topics) AS topic(value)'
            : 'json_each(s.topics) AS topic';
        $topics = DB::table('scenarios as s')->crossJoin(DB::raw($topicSource))
            ->whereIn('s.status', ['published', 'closed'])
            ->where('s.published_at', '<=', now())
            ->selectRaw('topic.value AS name, COUNT(*) AS total')
            ->groupBy('topic.value')->orderByDesc('total')->orderBy('name')->get();
        $today = now('Asia/Dhaka')->toDateString();
        $latestSlug = Scenario::query()->where('status', 'published')
            ->where('published_at', '<=', now())
            ->where(fn ($todayQuery) => $todayQuery->where('daily_slot', $today)
                ->orWhere(fn ($manual) => $manual->whereNull('daily_slot')
                    ->whereDate('published_at', now()->toDateString())))
            ->where(fn ($open) => $open->whereNull('expires_at')->orWhere('expires_at', '>', now()))
            ->orderByDesc('published_at')->orderByDesc('id')->value('slug');

        return Inertia::render('scenarios/Index', [
            'scenarios' => $scenarios,
            'topics' => $topics,
            'todaySlug' => $latestSlug,
            'filters' => [
                'tab' => $tab, 'search' => $search, 'topic' => $topic,
                'status' => $status, 'time' => $time, 'sort' => $sort,
            ],
            'canInteract' => (bool) ($request->user()?->onboarding_step >= 3
                && (!config('pmwaypoint.email_verification_required') || $request->user()?->hasVerifiedEmail())),
        ]);
    }

    /** Serve only the exact cover attached to a released scenario, without relying on public/storage. */
    public function cover(Scenario $scenario, string $filename): \Symfony\Component\HttpFoundation\StreamedResponse
    {
        $path = 'daily-challenges/'.$filename;
        abort_unless(preg_match('/\A[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}\.webp\z/i', $filename)
            && in_array($scenario->status, ['published', 'closed'], true)
            && $scenario->published_at?->lte(now())
            && $scenario->cover_image_path === $path, 404);

        // The public copy is preferred. A lost public copy must not force another paid image request.
        // The private disk is only read after verifying the exact published scenario association above.
        $disk = Storage::disk('public');
        if (! $disk->exists($path)) {
            $disk = Storage::disk('local');
            abort_unless($disk->exists($path), 404);
        }

        return $disk->response($path, $filename, [
            'Content-Type' => 'image/webp',
            'X-Content-Type-Options' => 'nosniff',
            'Cache-Control' => 'public, max-age=3600',
        ]);
    }

    public function show(Scenario $scenario, Request $request): \Symfony\Component\HttpFoundation\Response
    {
        abort_unless(in_array($scenario->status, ['published', 'closed'], true)
            && $scenario->published_at?->lte(now()), 404);
        if ($scenario->expires_at && $scenario->expires_at->lte(now())) {
            $scenario->status = 'closed';
        }

        $viewerId = $request->user()?->id;
        $scenario->loadCount(['reactions as reactions_count' => fn ($query) => $query
            ->whereIn('type', ReactionIconCatalog::allTypes())]);

        if ($viewerId) {
            $myActions = $scenario->reactions()->where('user_id', $viewerId)->pluck('type');
            $scenario->setAttribute('viewer_reaction', $myActions->first(fn ($type) => $type !== 'save'));
            $scenario->setAttribute('viewer_bookmarked', $myActions->contains('save'));
        } else {
            $scenario->setAttribute('viewer_reaction', null);
            $scenario->setAttribute('viewer_bookmarked', false);
        }

        $responses = $scenario->responses()
            ->whereNull('parent_id')
            ->with([
                'user:id,name',
                ...($viewerId ? ['reactions' => fn ($query) => $query->where('user_id', $viewerId)] : []),
                'user.profile' => fn ($q) => $q->where('visibility', 'public')->select('id', 'user_id', 'role', 'avatar_path'),
                'replies' => fn ($q) => $q->with([
                    'user:id,name',
                    'user.profile' => fn ($p) => $p->where('visibility', 'public')->select('id', 'user_id', 'role', 'avatar_path'),
                    ...($viewerId ? ['reactions' => fn ($reactions) => $reactions->where('user_id', $viewerId)] : []),
                ])->withCount('reactions')->oldest(),
            ])
            ->withCount('reactions')
            ->orderByDesc('is_community_helpful')
            ->orderByDesc('likes_count')
            ->orderByDesc('created_at')
            ->paginate(10);

        // Assessment details are private by default, including eager-loaded replies.
        // Only the author of a top-level response may receive their own review data.
        $canSeeFeedback = $viewerId !== null && \App\Domain\Billing\Queries\ModuleAccess::memberEnabled($request->user(), 'daily_history');
        $legacyFeedback = collect();
        foreach ($responses->getCollection() as $response) {
            if ($canSeeFeedback && (int) $response->user_id === (int) $viewerId) {
                $response->makeVisible(ScenarioResponse::PRIVATE_ASSESSMENT_FIELDS);
                if (collect($response->ai_feedback['criteria'] ?? [])->contains(
                    fn ($criterion) => ! isset($criterion['description'], $criterion['max_points'])
                )) {
                    $legacyFeedback->put($response->id, $response);
                }
            }
        }
        // Only old reviews without display metadata need this indexed, batched lookup.
        // Use the actual historical review version, never today's workspace rubric.
        if ($legacyFeedback->isNotEmpty()) {
            $versions = DB::table('scenario_ai_reviews as review')
                ->join('scenario_rubric_versions as rubric', 'rubric.id', '=', 'review.rubric_version_id')
                ->whereIn('review.response_id', $legacyFeedback->keys())
                ->where('rubric.scenario_id', $scenario->id)
                ->where('review.revision', '=', function ($query) {
                    $query->from('scenario_ai_reviews as latest')->selectRaw('MAX(latest.revision)')
                        ->whereColumn('latest.response_id', 'review.response_id');
                })
                ->pluck('rubric.criteria_json', 'review.response_id');
            foreach ($legacyFeedback as $id => $response) {
                $rubric = json_decode($versions->get($id) ?? '[]', true);
                $response->ai_feedback = \App\Domain\AI\Services\ScenarioAssessmentFeedback::withRubric(
                    $response->ai_feedback, $rubric ?? []
                );
            }
        }

        $related = Scenario::query()
            ->where('status', 'published')
            ->where('id', '!=', $scenario->id)
            ->limit(3)
            ->get(['id', 'slug', 'title', 'difficulty', 'focus']);

        return Inertia::render('scenarios/Show', [
            'scenario' => $scenario,
            'assessmentCriteria' => fn () => $this->assessmentCriteria($scenario),
            'responses' => $responses,
            'related' => $related,
        ])->toResponse($request)->header('Cache-Control', 'private, no-store');
    }

    /** Only public rubric descriptions and weights; no private review or model answer. */
    private function assessmentCriteria(Scenario $scenario): array
    {
        $rubric = DB::table('scenario_rubric_versions')->where('scenario_id', $scenario->id)
            ->orderByDesc('version')->first(['criteria_json']);

        return array_values(array_map(static fn (array $criterion): array => [
            'description' => $criterion['description'],
            'max_points' => (int) $criterion['max_points'],
        ], json_decode($rubric?->criteria_json ?? '[]', true) ?? []));
    }

    public function destroyResponse(Request $request, Scenario $scenario, ScenarioResponse $response): JsonResponse
    {
        abort_unless(in_array($scenario->status, ['published', 'closed'], true) && $scenario->published_at?->lte(now())
            && $response->scenario_id === $scenario->id && $response->parent_id === null, 404);
        abort_unless($response->user_id === $request->user()->id, 403);
        $request->validate(['confirmation' => ['required', 'string', 'regex:/\A\s*DELETE\s*\z/i']]);
        DB::transaction(function () use ($response, $request): void {
            $locked = ScenarioResponse::withTrashed()->whereKey($response->id)->lockForUpdate()->firstOrFail();
            if ($locked->trashed()) return;
            if (! $locked->delete()) throw new \RuntimeException('Challenge answer deletion did not complete.');
            DB::table('activity_audit_events')->insert([
                'actor_id' => $request->user()->id, 'member_id' => $locked->user_id,
                'event' => 'challenge_answer_deleted', 'subject_id' => $locked->id, 'occurred_at' => now(),
            ]);
        }, 3);
        return response()->json(['deleted' => true]);
    }

    public function respond(Request $request, Scenario $scenario): RedirectResponse|JsonResponse
    {
        app(PostCheckPolicy::class)->assertCanContribute($request->user()->id);
        abort_unless($scenario->status === 'published' && $scenario->published_at?->lte(now()), 404);
        if ($scenario->expires_at && $scenario->expires_at->lte(now())) {
            return back()->withErrors(['body' => 'This challenge has expired. You can still read existing responses.']);
        }
        $validated = $request->validate([
            'body' => ['required', 'string', 'min:2', 'max:10000'],
            ...\App\Domain\Community\Services\CommentMentions::rules(),
            'parent_id' => ['nullable', 'integer', Rule::exists('scenario_responses', 'id')
                ->where('scenario_id', $scenario->id)->whereNull('parent_id')->whereNull('deleted_at')],
        ]);

        $isReply = !empty($validated['parent_id']);

        // Community posting is independent of paid AI review. A score is persisted only
        // after an explicitly requested, validated rubric evaluation completes.
        $aiScore = null;
        $aiFeedback = null;
        $settings = app(DailyChallengeSettings::class)->get();
        $reviewRequested = ! $isReply && (bool) $scenario->daily_slot
            && $settings->auto_review;

        $createResponse = function () use ($scenario, $request, $validated, $reviewRequested, $aiScore, $aiFeedback): ScenarioResponse {
            if (isset($validated['parent_id'])) {
                abort_unless($scenario->responses()->whereKey($validated['parent_id'])->whereNull('parent_id')->lockForUpdate()->first(['id']), 422, 'This answer is no longer available.');
            }
            $mentions = [];
            if (! empty($validated['mentions']) && isset($validated['parent_id'])) {
                $rootId = (int) $validated['parent_id'];
                $targetId = (int) ($validated['reply_to_id'] ?? $rootId);
                $replyAuthor = $scenario->responses()->whereKey($targetId)
                    ->where(fn ($query) => $query->whereKey($rootId)->orWhere('parent_id', $rootId))->value('user_id');
                $mentions = \App\Domain\Community\Services\CommentMentions::resolve($request->user(), $validated['body'], $validated['mentions'], $replyAuthor === null ? null : (int) $replyAuthor);
            }
            return $scenario->responses()->create([
                'user_id' => $request->user()->id,
                'parent_id' => $validated['parent_id'] ?? null,
                'body' => $validated['body'],
                'mentions' => $mentions ?: null,
                'ai_score' => $aiScore,
                'ai_feedback' => $aiFeedback,
                'ai_review_status' => $reviewRequested ? 'queued' : null,
                'likes_count' => 0,
                'loves_count' => 0,
                'is_community_helpful' => false,
                'is_question' => str_ends_with(trim($validated['body']), '?'),
            ]);
        };
        $created = $isReply ? DB::transaction($createResponse, 3) : $createResponse();

        if ($isReply) {
            $parentUserId = (int) DB::table('scenario_responses')
                ->where('id', $validated['parent_id'])->value('user_id');
            app(\App\Domain\Notifications\ActivityNotifier::class)
                ->forScenarioReply($request->user(), $created, $parentUserId, $scenario->slug);
        }

        if ($reviewRequested) {
            try {
                QueueDailyChallengeReview::dispatch($created->id)->onQueue(config('pm-ai.queue'));
            } catch (Throwable $e) {
                $created->update(['ai_review_status' => 'failed', 'ai_review_error_code' => 'QUEUE_DELIVERY_FAILED']);
                report(new \RuntimeException('Daily Challenge review queue dispatch failed: '.$e::class));
            }
        }

        if ($request->expectsJson() && $isReply) {
            // Reuse the post comment editor without forcing a full Inertia reload.
            // Return only public profile fields; never serialize the member's private profile.
            $publicProfile = $request->user()->profile()->where('visibility', 'public')
                ->first(['role', 'avatar_path']);

            return response()->json(['reply' => [
                'id' => $created->id,
                'body' => $created->body,
                'mentions' => $created->mentions,
                'created_at' => $created->created_at->toISOString(),
                'reactions_count' => 0,
                'reactions' => [],
                'user' => [
                    'id' => $request->user()->id,
                    'name' => $request->user()->name,
                    'profile' => $publicProfile ? [
                        'role' => $publicProfile->role,
                        'avatar_path' => $publicProfile->avatar_path,
                    ] : null,
                ],
            ]], 201);
        }

        return back();
    }
}
