<?php

namespace App\Http\Controllers\Learning;

use App\Domain\Billing\Queries\CurrentMemberPlan;
use App\Domain\Community\Services\PostCheckPolicy;
use App\Http\Controllers\Controller;
use App\Models\LearningCourse;
use App\Services\Learning\CourseAccess;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

final class CourseReviewReplyController extends Controller
{
    public function store(Request $request, string $course, int $review, CourseAccess $access, CurrentMemberPlan $plans): RedirectResponse
    {
        $record = $this->course($request, $course, $access, $plans);
        abort_unless($record->reviews()->whereKey($review)->where('is_published', true)->exists(), 404);
        app(PostCheckPolicy::class)->assertCanContribute($request->user()->id);
        $body = $request->validate(['body' => ['required', 'string', 'max:2000']])['body'];
        DB::table('course_review_replies')->insert([
            'review_id' => $review, 'user_id' => $request->user()->id, 'body' => trim($body), 'created_at' => now(), 'updated_at' => now(),
        ]);

        return back();
    }

    public function destroy(Request $request, string $course, int $review, int $reply, CourseAccess $access, CurrentMemberPlan $plans): RedirectResponse
    {
        $this->course($request, $course, $access, $plans);
        abort_unless(DB::table('course_review_replies')->where(['id' => $reply, 'review_id' => $review, 'user_id' => $request->user()->id])->delete(), 404);

        return back();
    }

    private function course(Request $request, string $slug, CourseAccess $access, CurrentMemberPlan $plans): LearningCourse
    {
        abort_unless(Schema::hasTable('course_review_replies'), 404);
        $record = LearningCourse::query()->where('slug', $slug)->where('is_published', true)->firstOrFail();
        $access->ensureEnrolled($request, $record, $plans);

        return $record;
    }
}
