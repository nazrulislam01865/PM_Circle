<?php

namespace App\Http\Controllers\Scenario;

use App\Domain\AI\Services\ScenarioAssessmentFeedback;
use App\Domain\Billing\Queries\ModuleAccess;
use App\Domain\Community\Services\CommentMentions;
use App\Domain\Community\Services\PostCheckPolicy;
use App\Domain\DailyChallenge\Jobs\QueueDailyChallengeReview;
use App\Domain\DailyChallenge\Services\DailyChallengeSettings;
use App\Domain\DailyChallenge\Services\GrowthChallengeRead;
use App\Domain\Notifications\ActivityNotifier;
use App\Http\Controllers\Controller;
use App\Support\Admin\PublicPageContent;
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
use Symfony\Component\HttpFoundation\Response;
use Throwable;

class ScenarioController extends Controller
{
    /** Public, paginated scenario library. Topics are calculated in one grouped query. */
    public function index(Request $request): Response
    {
        $filters = $request->validate([
            'tab' => ['nullable', 'in:library,open,discussed,mine,saved'],
            'search' => ['nullable', 'string', 'max:80'],
            'topic' => ['nullable', 'string', 'max:100'],
            'status' => ['nullable', 'in:all,open,closed'],
            'time' => ['nullable', 'in:all,30d,3m,year'],
            'level' => ['nullable', 'string', 'max:80'],
            'completion' => ['nullable', 'in:completed,incomplete'],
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
            ->select(['id', 'slug', 'title', 'summary', 'topics', 'status', 'published_at', 'expires_at', 'daily_slot', 'cover_image_path', 'difficulty', 'minutes'])
            ->withCount([
                'responses as responses_count' => fn ($q) => $q->whereNull('parent_id')->publicWall(),
                'reactions as reactions_count' => fn ($q) => $q->whereIn('type', $reactionTypes),
            ])
            ->when(! empty($filters['level']), fn ($q) => $q->where('difficulty', $filters['level']))
            ->when(! empty($filters['completion']), function ($q) use ($filters, $viewerId) {
                if (! $viewerId) {
                    return $filters['completion'] === 'completed' ? $q->whereRaw('1 = 0') : $q;
                }
                $method = $filters['completion'] === 'completed' ? 'whereHas' : 'whereDoesntHave';

                return $q->$method('responses', fn ($r) => $r->where('user_id', $viewerId)->whereNull('parent_id'));
            })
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
            if (ModuleAccess::memberEnabled($request->user(), 'daily_history')) {
                $query->addSelect(['viewer_score' => ScenarioResponse::query()->select('ai_score')
                    ->whereColumn('scenario_id', 'scenarios.id')->where('user_id', $viewerId)->whereNull('parent_id')->oldest('id')->limit(1)]);
            }
            $query->addSelect([
                'viewer_reaction' => DB::table('scenario_reactions')->select('type')
                    ->whereColumn('scenario_id', 'scenarios.id')->where('user_id', $viewerId)
                    ->whereIn('type', $reactionTypes)->orderByDesc('id')->limit(1),
            ])->withExists([
                'responses as viewer_completed' => fn ($q) => $q->where('user_id', $viewerId)->whereNull('parent_id'),
                'reactions as viewer_bookmarked' => fn ($q) => $q->where('user_id', $viewerId)->where('type', 'save'),
            ]);
        }

        $scenarios = ($tab === 'discussed' || $sort === 'discussed'
            ? $query->orderByDesc('responses_count')->orderByDesc('published_at')
            : ($sort === 'oldest' ? $query->orderBy('published_at') : $query->orderByDesc('published_at')))
            ->orderByDesc('id')->paginate(9)->withQueryString();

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
        // With nothing published today, the newest open challenge takes the headline, so the page never opens empty.
        $latestChallenge = fn () => Scenario::query()->where('status', 'published')->where('published_at', '<=', now())
            ->where(fn ($open) => $open->whereNull('expires_at')->orWhere('expires_at', '>', now()))
            ->orderByDesc('published_at')->orderByDesc('id')->first(['id', 'slug', 'title', 'summary', 'published_at', 'minutes', 'cover_image_path', 'difficulty', 'topics']);
        $todaysChallenge = Scenario::query()->where('status', 'published')
            ->where('published_at', '<=', now())
            ->where(fn ($todayQuery) => $todayQuery->where('daily_slot', $today)
                ->orWhere(fn ($manual) => $manual->whereNull('daily_slot')
                    ->where('published_at', '>=', now('Asia/Dhaka')->startOfDay()->utc())))
            ->where(fn ($open) => $open->whereNull('expires_at')->orWhere('expires_at', '>', now()))
            ->orderByDesc('published_at')->orderByDesc('id')->first(['id', 'slug', 'title', 'summary', 'published_at', 'minutes', 'cover_image_path', 'difficulty', 'topics']);
        $headline = $todaysChallenge ?? $latestChallenge();
        // The headline card shows the member's own state, whatever page or filter the library is on.
        if ($headline && $viewerId) {
            $mine = fn () => ScenarioResponse::query()->where('scenario_id', $headline->id)
                ->where('user_id', $viewerId)->whereNull('parent_id')->oldest('id');
            $headline->setAttribute('viewer_completed', $mine()->exists());
            $headline->setAttribute('viewer_score', ModuleAccess::memberEnabled($request->user(), 'daily_history')
                ? $mine()->value('ai_score') : null);
            $headline->setAttribute('viewer_bookmarked', DB::table('scenario_reactions')
                ->where('scenario_id', $headline->id)->where('user_id', $viewerId)->where('type', 'save')->exists());
        }

        return Inertia::render('scenarios/Index', [
            'content' => fn () => PublicPageContent::load('daily-challenge'),
            'scenarios' => $scenarios,
            'topics' => $topics,
            'todaySlug' => $todaysChallenge?->slug,
            'featured' => $todaysChallenge,
            'latest' => $todaysChallenge ? null : $headline,
            'week' => fn () => GrowthChallengeRead::week($viewerId),
            'progress' => fn () => $viewerId ? GrowthChallengeRead::progress($request->user()) : null,
            'levels' => fn () => Scenario::query()->whereIn('status', ['published', 'closed'])->where('published_at', '<=', now())
                ->whereNotNull('difficulty')->where('difficulty', '!=', '')->distinct()->orderBy('difficulty')->pluck('difficulty'),
            'filters' => [
                'tab' => $tab, 'search' => $search, 'topic' => $topic,
                'level' => $filters['level'] ?? '', 'completion' => $filters['completion'] ?? '',
                'status' => $status, 'time' => $time, 'sort' => $sort,
            ],
            'canInteract' => (bool) ($request->user()?->onboarding_step >= 3
                && (! config('pmwaypoint.email_verification_required') || $request->user()?->hasVerifiedEmail())),
        ])->toResponse($request)->header('Cache-Control', 'private, no-store');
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

    public function show(Scenario $scenario, Request $request): Response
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

        $ownAnswer = $viewerId ? $scenario->responses()->whereNull('parent_id')->where('user_id', $viewerId)->oldest('id')->first() : null;
        $responses = $scenario->responses()
            ->where(fn ($q) => $q->whereNull('visibility') // pre-growth discussions
                ->when($ownAnswer, fn ($wall) => $wall->orWhereIn('visibility', ['public', 'anonymous'])
                    ->orWhere(fn ($ownPrivate) => $ownPrivate->where('visibility', 'private')
                        ->where('user_id', $viewerId)->where('id', '!=', $ownAnswer->id))))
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
        $canSeeFeedback = $viewerId !== null && ModuleAccess::memberEnabled($request->user(), 'daily_history');
        $legacyFeedback = collect();
        $ownAnswer = $ownAnswer ? ($responses->getCollection()->firstWhere('id', $ownAnswer->id) ?? $ownAnswer) : null;
        foreach ($responses->getCollection()->concat($ownAnswer ? [$ownAnswer] : [])->unique('id') as $response) {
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
                $response->ai_feedback = ScenarioAssessmentFeedback::withRubric(
                    $response->ai_feedback, $rubric ?? []
                );
            }
        }

        foreach ($responses->getCollection() as $response) {
            if ($response->visibility !== 'anonymous') {
                continue;
            }
            $response->setAttribute('viewer_is_author', $viewerId !== null && (int) $response->user_id === (int) $viewerId);
            $response->makeHidden(['user_id', 'user']);
        }

        $related = Scenario::query()
            ->where('status', 'published')
            ->where('published_at', '<=', now())
            ->where('id', '!=', $scenario->id)
            ->limit(3)
            ->get(['id', 'slug', 'title', 'difficulty', 'focus']);

        return Inertia::render('scenarios/Show', [
            'content' => fn () => PublicPageContent::load('daily-challenge'),
            'scenario' => $scenario,
            'ownAnswer' => $ownAnswer?->only(array_filter(['id', 'body', 'visibility', $canSeeFeedback ? 'ai_feedback' : null, $canSeeFeedback ? 'ai_review_status' : null, $canSeeFeedback ? 'ai_score' : null])),
            'reviewAvailable' => fn () => (bool) $scenario->daily_slot && (bool) app(DailyChallengeSettings::class)->get()->auto_review
                && (! $viewerId || ! ScenarioResponse::hasPriorAnswer($scenario->id, $viewerId)),
            'draft' => fn () => $viewerId && ! $ownAnswer ? DB::table('scenario_response_drafts')->where('scenario_id', $scenario->id)
                ->where('user_id', $viewerId)->first(['body', 'visibility']) : null,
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
            if ($locked->trashed()) {
                return;
            }
            if (! $locked->delete()) {
                throw new \RuntimeException('Challenge answer deletion did not complete.');
            }
            DB::table('activity_audit_events')->insert([
                'actor_id' => $request->user()->id, 'member_id' => $locked->user_id,
                'event' => 'challenge_answer_deleted', 'subject_id' => $locked->id, 'occurred_at' => now(),
            ]);
        }, 3);

        return response()->json(['deleted' => true]);
    }

    public function draft(Request $request, Scenario $scenario): JsonResponse
    {
        abort_unless($scenario->status === 'published' && $scenario->published_at?->lte(now()) && (! $scenario->expires_at || $scenario->expires_at->isFuture()), 404);
        $data = $request->validate(['body' => ['nullable', 'string', 'max:10000'], 'visibility' => ['required', Rule::in(['private', 'public', 'anonymous'])]]);
        DB::transaction(function () use ($data, $scenario, $request) {
            $id = $request->user()->id;
            DB::table('users')->where('id', $id)->lockForUpdate()->first(['id']);
            abort_if($scenario->responses()->where('user_id', $id)->whereNull('parent_id')->exists(), 409, 'Response already submitted.');
            $key = ['scenario_id' => $scenario->id, 'user_id' => $id];
            if (trim($data['body'] ?? '') === '') {
                DB::table('scenario_response_drafts')->where($key)->delete();
            } else {
                DB::table('scenario_response_drafts')->upsert([[...$key, 'body' => $data['body'], 'visibility' => $data['visibility'], 'created_at' => now(), 'updated_at' => now()]], ['scenario_id', 'user_id'], ['body', 'visibility', 'updated_at']);
            }
        }, 3);

        return response()->json(['saved' => true])->header('Cache-Control', 'private, no-store');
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
            'visibility' => ['sometimes', Rule::in(['private', 'public', 'anonymous'])],
            ...CommentMentions::rules(),
            'parent_id' => ['nullable', 'integer', Rule::exists('scenario_responses', 'id')
                ->where('scenario_id', $scenario->id)->whereNull('parent_id')->whereNull('deleted_at')],
        ]);

        $isReply = ! empty($validated['parent_id']);

        // Community posting is independent of paid AI review. A score is persisted only
        // after an explicitly requested, validated rubric evaluation completes.
        $aiScore = null;
        $aiFeedback = null;
        $settings = app(DailyChallengeSettings::class)->get();
        $reviewRequested = ! $isReply && (bool) $scenario->daily_slot
            && $settings->auto_review;

        $createResponse = function (bool $queueReview = false, bool $followUp = false) use ($scenario, $request, $validated, $aiScore, $aiFeedback): ScenarioResponse {
            if (isset($validated['parent_id'])) {
                $parent = $scenario->responses()->whereKey($validated['parent_id'])->whereNull('parent_id')->lockForUpdate()->first();
                abort_unless($parent && $parent->sharedWith((int) $request->user()->id), 422, 'This answer is not available for replies.');
            }
            $mentions = [];
            if (! empty($validated['mentions']) && isset($validated['parent_id'])) {
                $rootId = (int) $validated['parent_id'];
                $targetId = (int) ($validated['reply_to_id'] ?? $rootId);
                $replyAuthor = $scenario->responses()->whereKey($targetId)
                    ->where(fn ($query) => $query->whereKey($rootId)->orWhere('parent_id', $rootId))
                    ->where(fn ($q) => $q->whereNull('visibility')->orWhere('visibility', '!=', 'anonymous'))->value('user_id');
                $mentions = CommentMentions::resolve($request->user(), $validated['body'], $validated['mentions'], $replyAuthor === null ? null : (int) $replyAuthor);
            }

            return $scenario->responses()->create([
                'user_id' => $request->user()->id,
                'visibility' => isset($validated['parent_id']) ? null : ($validated['visibility'] ?? ($followUp ? 'public' : null)),
                'parent_id' => $validated['parent_id'] ?? null,
                'body' => $validated['body'],
                'mentions' => $mentions ?: null,
                'ai_score' => $aiScore,
                'ai_feedback' => $aiFeedback,
                'ai_review_status' => $queueReview ? 'queued' : null,
                'likes_count' => 0,
                'loves_count' => 0,
                'is_community_helpful' => false,
                'is_question' => str_ends_with(trim($validated['body']), '?'),
            ]);
        };
        $created = DB::transaction(function () use ($isReply, $createResponse, $request, $scenario, $reviewRequested) {
            if ($isReply) {
                return $createResponse();
            }
            // Serializes submit with pending draft saves for this member.
            DB::table('users')->where('id', $request->user()->id)->lockForUpdate()->first(['id']);
            // Follow-ups are saved normally. Only the first top-level contribution can ever
            // enter assessment, even if it was private, later deleted, or review was disabled.
            $followUp = ScenarioResponse::hasPriorAnswer($scenario->id, $request->user()->id);
            $answer = $createResponse($reviewRequested && ! $followUp, $followUp);
            DB::table('scenario_response_drafts')->where('user_id', $request->user()->id)->where('scenario_id', $scenario->id)->delete();

            return $answer;
        }, 3);

        if ($isReply) {
            $parentUserId = (int) DB::table('scenario_responses')
                ->where('id', $validated['parent_id'])->value('user_id');
            app(ActivityNotifier::class)
                ->forScenarioReply($request->user(), $created, $parentUserId, $scenario->slug);
        }

        if ($created->ai_review_status === 'queued') {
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
