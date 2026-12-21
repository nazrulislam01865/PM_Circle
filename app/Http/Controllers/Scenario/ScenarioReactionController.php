<?php

namespace App\Http\Controllers\Scenario;

use App\Domain\Notifications\ActivityNotifier;
use App\Http\Controllers\Controller;
use App\Models\Scenario;
use App\Models\ScenarioResponse;
use App\Support\Community\ReactionIconCatalog;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;

class ScenarioReactionController extends Controller
{
    /** The existing save reaction is independent of emoji reactions. */
    public function bookmark(Request $request, Scenario $scenario): RedirectResponse
    {
        abort_unless(in_array($scenario->status, ['published', 'closed'], true) && $scenario->published_at?->lte(now()), 404);
        DB::table('scenario_reactions')->insertOrIgnore([
            'scenario_id' => $scenario->id,
            'user_id' => $request->user()->id,
            'type' => 'save',
            'created_at' => now(),
            'updated_at' => now(),
        ]);

        return back();
    }

    public function unbookmark(Request $request, Scenario $scenario): RedirectResponse
    {
        abort_unless(in_array($scenario->status, ['published', 'closed'], true) && $scenario->published_at?->lte(now()), 404);
        $scenario->reactions()->where('user_id', $request->user()->id)->where('type', 'save')->delete();

        return back();
    }

    public function reactToScenario(Request $request, Scenario $scenario): JsonResponse|RedirectResponse
    {
        abort_unless(in_array($scenario->status, ['published', 'closed'], true) && $scenario->published_at?->lte(now()), 404);
        $type = $request->validate(['type' => ['required', Rule::in(ReactionIconCatalog::activeTypes())]])['type'];

        // Existing scenario_reactions supports multiple types and 'save'. Locking
        // the member row serializes this member's reaction changes without locking
        // the popular scenario row. Leave any 'save' interaction untouched.
        DB::transaction(function () use ($request, $scenario, $type): void {
            DB::table('users')->where('id', $request->user()->id)->lockForUpdate()->first(['id']);
            $reactions = DB::table('scenario_reactions')->where('user_id', $request->user()->id)
                ->where('scenario_id', $scenario->id)->whereIn('type', ReactionIconCatalog::allTypes());
            $reactions->where('type', '!=', $type)->delete();
            DB::table('scenario_reactions')->insertOrIgnore([
                'user_id' => $request->user()->id, 'scenario_id' => $scenario->id,
                'type' => $type, 'created_at' => now(), 'updated_at' => now(),
            ]);
        });

        return $this->result($request, $type, $scenario->reactions()->whereIn('type', ReactionIconCatalog::allTypes())->count());
    }

    public function unreactToScenario(Request $request, Scenario $scenario): JsonResponse|RedirectResponse
    {
        abort_unless(in_array($scenario->status, ['published', 'closed'], true) && $scenario->published_at?->lte(now()), 404);
        DB::transaction(function () use ($request, $scenario): void {
            DB::table('users')->where('id', $request->user()->id)->lockForUpdate()->first(['id']);
            $scenario->reactions()->where('user_id', $request->user()->id)
                ->whereIn('type', ReactionIconCatalog::allTypes())->delete();
        });

        return $this->result($request, null, $scenario->reactions()->whereIn('type', ReactionIconCatalog::allTypes())->count());
    }

    public function reactToResponse(Request $request, Scenario $scenario, ScenarioResponse $response): JsonResponse|RedirectResponse
    {
        $this->ensureResponse($scenario, $response);
        $type = $request->validate(['type' => ['required', Rule::in(ReactionIconCatalog::activeTypes())]])['type'];
        $reaction = $response->reactions()->updateOrCreate(
            ['user_id' => $request->user()->id], ['type' => $type],
        );
        if ($reaction->wasRecentlyCreated) {
            app(ActivityNotifier::class)
                ->forScenarioReaction($request->user(), $response, $scenario->slug);
        }

        return $this->result($request, $type, $response->reactions()->count());
    }

    public function unreactToResponse(Request $request, Scenario $scenario, ScenarioResponse $response): JsonResponse|RedirectResponse
    {
        $this->ensureResponse($scenario, $response);
        $response->reactions()->where('user_id', $request->user()->id)->delete();

        return $this->result($request, null, $response->reactions()->count());
    }

    private function ensureResponse(Scenario $scenario, ScenarioResponse $response): void
    {
        abort_unless($scenario->status === 'published' && $scenario->published_at?->lte(now()) && $response->scenario_id === $scenario->id
            && ($response->parent_id === null ? $response->sharedWith((int) request()->user()->id) : ($response->parent?->sharedWith((int) request()->user()->id) ?? false)), 404);
    }

    private function result(Request $request, ?string $reaction, int $count): JsonResponse|RedirectResponse
    {
        return $request->expectsJson()
            ? response()->json(['reaction' => $reaction, 'count' => $count])
            : back();
    }
}
