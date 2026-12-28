<?php

namespace App\Services\Learning;

use App\Domain\Billing\Queries\MemberFeatureAccess;
use App\Domain\Billing\Queries\ModuleAccess;
use App\Models\LearningCourse;
use App\Models\User;
use Illuminate\Support\Facades\DB;

/** Only requested by a member opening the private reading library. No lesson bodies are returned. */
final class CourseReadingLibrary
{
    public function page(User $member, string $plan, int $page): array
    {
        $tiers = array_values(array_filter(['free', 'plus', 'paid', 'pro'], fn ($tier) => MemberFeatureAccess::allowsCourse($plan, $tier)));
        $enrolled = DB::table('learning_demo_course_enrollments')->where('user_id', $member->id)->select('course_slug');
        $permitted = LearningCourse::query()->where(fn ($course) => $course->where('is_published', true)->orWhereNotNull('archived_at'))->whereIn('access_tier', $tiers)
            ->whereIn('slug', $enrolled)->select('id');
        $marks = DB::table('learning_lesson_annotations')->where('user_id', $member->id)->whereIn('course_id', clone $permitted)
            ->when(! ModuleAccess::enabled($plan, 'course_qa'), fn ($query) => $query->where('kind', '<>', 'discussion'))
            ->selectRaw("course_id, lesson_key, id, updated_at, kind, quote, body, NULL as card_key, 'annotation' as source");
        $notes = DB::table('learning_course_lesson_progress')->where('user_id', $member->id)->whereIn('course_id', clone $permitted)
            ->whereNotNull('notes')->where('notes', '<>', '')
            ->selectRaw("course_id, lesson_key, id, updated_at, 'note' as kind, NULL as quote, notes as body, NULL as card_key, 'lesson' as source");
        $cues = DB::table('learning_lesson_cues')->where('user_id', $member->id)->whereIn('course_id', $permitted)
            ->selectRaw("course_id, lesson_key, id, updated_at, 'cue' as kind, NULL as quote, NULL as body, card_key, 'cue' as source");
        $rows = DB::query()->fromSub($marks->unionAll($notes)->unionAll($cues), 'items')
            ->orderByDesc('updated_at')->orderBy('source')->orderByDesc('id')->simplePaginate(30, ['*'], 'page', $page);
        $courses = LearningCourse::query()->whereIn('id', collect($rows->items())->pluck('course_id')->unique())->get(['id','title','slug','lessons'])->keyBy('id');
        $lessons = $courses->map(fn ($course) => collect(app(CourseLessonProgress::class)->lessons($course))
            ->mapWithKeys(fn ($lesson, $index) => [$lesson['key'] => ['position'=>$index + 1, 'data'=>$lesson]]));
        $items = collect($rows->items())->map(function ($r) use ($courses, $lessons) {
            $course = $courses->get($r->course_id);
            if (! $course) return null;
            $matched = $lessons[$r->course_id]->get($r->lesson_key);
            $cue = $r->kind === 'cue' && $matched ? collect(app(LessonInteractions::class)->cards($matched['data']))->firstWhere('key', $r->card_key) : null;
            if ($r->kind === 'cue' && ! $cue) return null;
            return ['id'=>(int)$r->id,'source'=>$r->source,'course'=>$course->title,'slug'=>$course->slug,'lesson'=>$matched['data']['title'] ?? 'Previous lesson version',
                'position'=>$matched['position'] ?? null,'kind'=>$r->kind,'quote'=>$cue['question'] ?? $r->quote,'body'=>$cue['answer'] ?? $r->body,
                'lessonKey'=>$matched['data']['key'] ?? null,'cardKey'=>$cue['key'] ?? null];
        })->filter()->values()->all();
        return ['items'=>$items,'page'=>$page,'more'=>$rows->hasMorePages()];
    }
}
