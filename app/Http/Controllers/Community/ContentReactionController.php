<?php

namespace App\Http\Controllers\Community;

use App\Domain\Billing\Queries\CurrentMemberPlan;
use App\Domain\Community\Queries\ContentReactions;
use App\Http\Controllers\Controller;
use App\Models\LearningCourse;
use App\Services\Learning\CourseAccess;
use App\Support\Community\ReactionIconCatalog;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;

final class ContentReactionController extends Controller
{
    public const TARGETS = ['event-comment', 'lesson-comment', 'review', 'review-reply'];

    public function store(Request $request, string $target, int $id, CourseAccess $access, CurrentMemberPlan $plans): JsonResponse
    {
        $this->ensureTarget($request, $target, $id, $access, $plans);
        $type = $request->validate(['type' => ['required', Rule::in(ReactionIconCatalog::activeTypes(true))]])['type'];
        DB::table('content_reactions')->upsert(
            [['target' => $target, 'target_id' => $id, 'user_id' => $request->user()->id, 'type' => $type, 'created_at' => now(), 'updated_at' => now()]],
            ['target', 'target_id', 'user_id'], ['type', 'updated_at'],
        );

        return $this->state($request, $target, $id);
    }

    public function destroy(Request $request, string $target, int $id, CourseAccess $access, CurrentMemberPlan $plans): JsonResponse
    {
        $this->ensureTarget($request, $target, $id, $access, $plans);
        DB::table('content_reactions')->where(['target' => $target, 'target_id' => $id, 'user_id' => $request->user()->id])->delete();

        return $this->state($request, $target, $id);
    }

    private function state(Request $request, string $target, int $id): JsonResponse
    {
        $summary = ContentReactions::summaries($target, [$id], $request->user()->id)[$id];

        return response()->json(['reaction' => $summary['viewer'], 'count' => $summary['total']]);
    }

    /** Only published content the member can open may be reacted to. */
    private function ensureTarget(Request $request, string $target, int $id, CourseAccess $access, CurrentMemberPlan $plans): void
    {
        abort_unless(ContentReactions::available(), 404);
        if ($target === 'event-comment') {
            abort_unless(DB::table('community_event_comments')->where('id', $id)->where('status', 'approved')->exists(), 404);

            return;
        }
        $courseId = match ($target) {
            'lesson-comment' => DB::table('learning_lesson_comments')->where('id', $id)->where('status', 'approved')->value('course_id'),
            'review' => DB::table('learning_course_reviews')->where('id', $id)->where('is_published', true)->value('course_id'),
            'review-reply' => DB::table('course_review_replies as reply')->join('learning_course_reviews as review', 'review.id', '=', 'reply.review_id')
                ->where('reply.id', $id)->where('review.is_published', true)->value('review.course_id'),
        };
        abort_unless($courseId, 404);
        $course = LearningCourse::query()->where('is_published', true)->findOrFail($courseId);
        $access->ensureEnrolled($request, $course, $plans);
    }
}
