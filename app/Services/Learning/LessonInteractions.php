<?php

namespace App\Services\Learning;

use App\Domain\Community\Queries\CommenterCards;
use App\Domain\Community\Queries\ContentReactions;
use App\Domain\Community\Services\PostCheckPolicy;
use App\Domain\Learning\Versions\LearnerRecords;
use App\Models\LearningCourse;
use App\Models\LearningCourseQuestion;
use App\Models\User;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;

final class LessonInteractions
{
    public static function reference(array $lesson): string
    {
        return empty($lesson['uid']) ? $lesson['key'] : hash('sha256', $lesson['uid']);
    }

    public static function questionVersion(LearningCourseQuestion $question): string
    {
        return hash('sha256', json_encode([...$question->only(['prompt','options','correct_option','explanation','scenario_text','scenario_video_url']), ...array_filter($question->only(['incorrect_feedback','revisit_section_order']), fn ($value) => $value !== null), ...($question->question_type && $question->question_type !== 'single_choice' ? ['question_type' => $question->question_type] : [])], JSON_THROW_ON_ERROR));
    }

    public function feedback(LearningCourseQuestion $question, string $option): array
    {
        $correct = QuestionAnswers::grade($question->toArray(), $option);
        return ['selected' => $option, 'correct' => $correct, 'correctOption' => $question->correct_option, 'explanation' => $correct === false && ! $question->option_explanations ? ($question->incorrect_feedback ?: $question->explanation) : $question->explanation, 'correctExplanation' => $question->explanation, 'optionExplanations' => $question->option_explanations, 'revisitSectionOrder' => $question->revisit_section_order];
    }

    public function checked(User $user, LearningCourse $course, array $lesson, Collection $questions): array
    {
        $rows = DB::table('learning_lesson_checks')->where($this->identity($user, $course, $lesson))->get()->keyBy('question_id');
        $result = [];
        foreach ($questions as $question) {
            $row = $rows->get($question->id);
            if ($row && $row->question_version === self::questionVersion($question)) {
                $result[$question->id] = $this->feedback($question, $row->option);
            }
        }
        return $result;
    }

    public function recordCheck(User $user, LearningCourse $course, array $lesson, LearningCourseQuestion $question, string $option): array
    {
        DB::table('learning_lesson_checks')->upsert([[...$this->identity($user, $course, $lesson), 'question_id' => $question->id, 'question_version' => self::questionVersion($question), 'option' => $option, 'created_at' => now(), 'updated_at' => now()]], ['user_id','course_id','lesson_key','question_id'], ['question_version','option','updated_at']);
        return $this->feedback($question, $option);
    }

    public function cards(array $lesson): array
    {
        $cards = $lesson['cue_cards'] ?? $lesson['faq'] ?? [];
        $result = [];
        foreach ($cards as $card) {
            if (blank($card['question'] ?? null) || blank($card['answer'] ?? null)) continue;
            $key = hash('sha256', json_encode([$card['question'], $card['answer']], JSON_THROW_ON_ERROR));
            $result[$key] = ['key' => $key, 'question' => $card['question'], 'answer' => $card['answer']];
        }
        return array_values($result);
    }

    private function identity(User $user, LearningCourse $course, array $lesson): array
    {
        return ['user_id' => $user->id, 'course_id' => $course->id, 'lesson_key' => $lesson['key']];
    }

    private function scope(LearningCourse $course, array $lesson): array
    {
        return ['course_id' => $course->id, 'lesson_ref' => self::reference($lesson)];
    }

    public function snapshot(User $user, LearningCourse $course, array $lesson, Collection $questions): array
    {
        $identity = $this->identity($user, $course, $lesson);
        $cards = $this->cards($lesson);
        $cues = DB::table('learning_lesson_cues')->where($identity)->whereIn('card_key', array_column($cards, 'key'))->get(['card_key','due_at'])->mapWithKeys(fn ($row) => [$row->card_key => ['dueAt' => $row->due_at ? \Illuminate\Support\Carbon::parse($row->due_at)->toIso8601String() : null]])->all();
        return ['cards' => $cards, 'cueState' => (object) $cues, 'checked' => (object) $this->checked($user, $course, $lesson, $questions), 'annotations' => $this->annotations($identity), 'discussion' => $this->discussion($user, $course, $lesson)];
    }

    private function annotations(array $identity): array
    {
        return DB::table('learning_lesson_annotations')->where($identity)->orderBy('id')->get(['id','kind','start_offset','quote','body','comment_id'])->map(fn ($row) => ['id' => $row->id, 'kind' => $row->kind, 'start' => $row->start_offset, 'quote' => $row->quote, 'body' => $row->body, 'commentId' => $row->comment_id])->all();
    }

    /** Course-wide private notes, loaded only when the member opens All notes. */
    public function courseNotes(User $user, LearningCourse $course): array
    {
        $scope = ['user_id' => $user->id, 'course_id' => $course->id];
        $lessons = app(CourseLessonProgress::class)->lessons($course);
        $notes = DB::table('learning_course_lesson_progress')->where($scope)
            ->whereNotNull('notes')->where('notes', '<>', '')->get(['lesson_key', 'notes'])->keyBy('lesson_key');
        $annotations = DB::table('learning_lesson_annotations')->where($scope)->orderBy('id')
            ->get(['lesson_key', 'id', 'kind', 'quote', 'body'])->groupBy('lesson_key');
        $result = [];
        $seen = [];
        foreach ($lessons as $index => $lesson) {
            $key = $lesson['key'];
            $seen[] = $key;
            $note = $notes->get($key)?->notes ?? '';
            $items = $annotations->get($key, collect());
            if (trim($note) !== '' || $items->isNotEmpty()) {
                $result[] = ['key' => $key, 'position' => $index + 1, 'title' => $lesson['title'], 'note' => $note, 'annotations' => $items->values()->all()];
            }
        }
        // Retain access to private notes for old content versions; never attach them to an unrelated lesson.
        $left = array_values(array_map('strval', array_diff($notes->keys()->merge($annotations->keys())->unique()->all(), $seen)));
        $archived = LearnerRecords::archived($course->id, $left);
        foreach ($left as $key) {
            $result[] = ['key' => $key, 'position' => null, 'title' => $archived[$key]['title'] ?? 'Previous lesson version', 'earlier' => self::earlierLink($course, $lessons, $archived[$key] ?? null, $key), 'note' => $notes->get($key)?->notes ?? '', 'annotations' => $annotations->get($key, collect())->values()->all()];
        }
        return $result;
    }

    /** @return array{until: string|null, href: string, current: int|null}|null */
    private static function earlierLink(LearningCourse $course, array $lessons, ?array $entry, string $key): ?array
    {
        $index = $entry && $entry['uid'] ? array_search($entry['uid'], array_map(fn (array $lesson): ?string => $lesson['uid'] ?? null, $lessons), true) : false;

        return $entry === null ? null : ['until' => $entry['until'], 'href' => route('learning.courses.earlier', ['course' => $course->slug, 'key' => $key], false), 'current' => $index === false ? null : $index + 1];
    }

    /** What a member marked in earlier text of this lesson. @return array{count: int, href: string}|null */
    public function earlier(User $user, LearningCourse $course, array $lesson): ?array
    {
        if (empty($lesson['uid'])) return null;
        $scope = ['user_id' => $user->id, 'course_id' => $course->id];
        $keys = DB::table('learning_lesson_annotations')->where($scope)->where('lesson_key', '<>', $lesson['key'])->selectRaw('lesson_key, COUNT(*) AS total')->groupBy('lesson_key')->pluck('total', 'lesson_key');
        $own = array_filter(LearnerRecords::archived($course->id, array_map('strval', $keys->keys()->all())), fn (array $entry): bool => $entry['uid'] === $lesson['uid']);
        if ($own === []) return null;
        uasort($own, fn (array $a, array $b): int => $b['version'] <=> $a['version']);

        return ['count' => (int) $keys->only(array_keys($own))->sum(), 'href' => route('learning.courses.earlier', ['course' => $course->slug, 'key' => array_key_first($own)], false)];
    }

    private function visible(string $table, User $user, LearningCourse $course, array $lesson): \Illuminate\Database\Query\Builder
    {
        return DB::table($table)->where($this->scope($course, $lesson))->where(fn ($q) => $q->where($table.'.status','approved')->orWhere($table.'.user_id',$user->id));
    }

    private function recommendation(User $user, LearningCourse $course, array $lesson): array
    {
        $query = DB::table('learning_lesson_recommendations')->where($this->scope($course, $lesson));
        return ['recommended' => (clone $query)->where('user_id',$user->id)->exists(), 'recommendCount' => (clone $query)->count(), 'recommenders' => $query->join('users','users.id','=','learning_lesson_recommendations.user_id')->orderByDesc('learning_lesson_recommendations.id')->limit(3)->pluck('users.name')->all()];
    }

    public function discussion(User $user, LearningCourse $course, array $lesson, int $after = 0, ?int $focus = null): array
    {
        if (! \App\Domain\Billing\Queries\ModuleAccess::enabled(app(\App\Domain\Billing\Queries\CurrentMemberPlan::class)->code($user), 'course_qa')) return ['items' => [], 'count' => 0, 'next' => null, 'recommended' => false, 'recommendCount' => 0, 'recommenders' => []];
        $query = $this->visible('learning_lesson_comments', $user, $course, $lesson);
        $count = (clone $query)->count();
        // Focus loads the source and its ancestor chain; normal browsing is bounded cursor pagination.
        if ($focus) {
            $ids = [];
            $next = $focus;
            for ($depth = 0; $next && $depth < 20; $depth++) {
                $row = (clone $query)->where('id',$next)->first(['id','parent_id']);
                if (! $row) break;
                $ids[] = $row->id;
                $next = $row->parent_id;
            }
            $query->whereIn('learning_lesson_comments.id', $ids);
        } else {
            $query->where('learning_lesson_comments.id','>',$after);
        }
        $rows = $query->leftJoin('users','users.id','=','learning_lesson_comments.user_id')->orderBy('learning_lesson_comments.id')->limit(51)->get(['learning_lesson_comments.*','users.name']);
        $page = $rows->take(50);
        $cards = CommenterCards::for($page->pluck('user_id')->all(), $user);
        $reactions = ContentReactions::summaries('lesson-comment', $page->pluck('id')->all(), $user->id);
        $items = $page->map(fn ($row) => ['id'=>$row->id,'parent'=>$row->parent_id,'author'=>$row->name ?? 'Member','own'=>(int)$row->user_id === (int)$user->id,'body'=>$row->body,'status'=>$row->status,'createdAt'=>\Illuminate\Support\Carbon::parse($row->created_at)->toIso8601String(),'avatar_path'=>$cards[$row->user_id]['avatar_path'] ?? null,'reactions'=>$reactions[$row->id] ?? null])->values()->all();
        return ['items'=>$items,'count'=>$count,'next'=>$rows->count()>50 ? $items[49]['id'] : null, ...$this->recommendation($user,$course,$lesson)];
    }

    public function act(User $user, LearningCourse $course, array $lesson, array $data): array
    {
        $identity = $this->identity($user, $course, $lesson);
        $scope = $this->scope($course, $lesson);
        $memberScope = [...$scope,'user_id'=>$user->id];
        switch ($data['action']) {
            case 'all-notes': return ['lessons' => $this->courseNotes($user, $course)];
            case 'reset-checks':
                DB::table('learning_lesson_checks')->where($identity)->delete();
                return ['message' => 'Knowledge check reset.'];
            case 'discussion': return $this->discussion($user,$course,$lesson,(int)($data['after']??0),$data['focus']??null);
            case 'reviews':
                abort(410, 'Reviews are now available on the course page.');
            case 'cue':
                abort_unless(in_array($data['card'], array_column($this->cards($lesson),'key'),true),404);
                $card = [...$identity,'card_key'=>$data['card']];
                if ($data['result']==='remove') {
                    DB::table('learning_lesson_cues')->where($card)->delete();
                    return ['dueAt'=>null];
                }
                if ($data['result']==='tried') {
                    DB::table('learning_lesson_cues')->insertOrIgnore([...$card,'due_at'=>now(),'created_at'=>now(),'updated_at'=>now()]);
                } else {
                    DB::table('learning_lesson_cues')->upsert([[...$card,'due_at'=>$data['result']==='again'?now():now()->addDays(7),'created_at'=>now(),'updated_at'=>now()]],['user_id','course_id','lesson_key','card_key'],['due_at','updated_at']);
                }
                $due = DB::table('learning_lesson_cues')->where($card)->value('due_at');
                return ['dueAt'=>$due?\Illuminate\Support\Carbon::parse($due)->toIso8601String():null];
            case 'recommend':
                if ($data['recommended']) DB::table('learning_lesson_recommendations')->insertOrIgnore([...$memberScope,'created_at'=>now(),'updated_at'=>now()]);
                else DB::table('learning_lesson_recommendations')->where($memberScope)->delete();
                return $this->recommendation($user,$course,$lesson);
            case 'comment':
                app(PostCheckPolicy::class)->assertCanContribute($user->id);
                $parent = $data['parent']??null;
                if ($parent) {
                    $current = $parent;
                    for ($depth=0; $current; $depth++) {
                        if ($depth>=19) throw ValidationException::withMessages(['parent'=>'Reply depth limit reached.']);
                        $row=DB::table('learning_lesson_comments')->where($scope)->where('status','approved')->where('id',$current)->first(['parent_id']);
                        abort_unless($row,404);
                        $current=$row->parent_id;
                    }
                }
                $version = (string) Str::uuid();
                $id = DB::table('learning_lesson_comments')->insertGetId([...$memberScope,'parent_id'=>$parent,'body'=>$data['body'],'status'=>'approved','version'=>$version,'created_at'=>now(),'updated_at'=>now()]);
                return $this->discussion($user,$course,$lesson,0,$id);
            case 'review':
            case 'delete-review':
                abort(410, 'Ratings and comments are now managed on the course page.');
            case 'retry':
                abort(410, 'Automated checking has been retired. Submit a new contribution instead.');
            case 'annotation':
                if (DB::table('learning_lesson_annotations')->where($identity)->count() >= 200) {
                    throw ValidationException::withMessages(['quote'=>'You can save up to 200 reading notes and discussion excerpts per lesson.']);
                }
                $kind=$data['kind'];
                $start=$data['start']??null;
                $quote=$data['quote']??'';
                $comment=null;
                if ($kind==='discussion') {
                    $source=DB::table('learning_lesson_comments')->where($scope)->where('status','approved')->where('id',$data['comment'])->first(['id','body']);
                    abort_unless($source,404);
                    $comment=$source->id; $quote=$source->body; $start=null;
                } else {
                    if (mb_substr($lesson['body'],$start,mb_strlen($quote))!==$quote) throw ValidationException::withMessages(['quote'=>'Select text from the current lesson.']);
                }
                $row=[...$identity,'kind'=>$kind,'start_offset'=>$start,'quote'=>$quote,'body'=>$data['body']??null,'comment_id'=>$comment,'created_at'=>now(),'updated_at'=>now()];
                if ($comment) DB::table('learning_lesson_annotations')->insertOrIgnore($row);
                else DB::table('learning_lesson_annotations')->insert($row);
                return ['annotations'=>$this->annotations($identity)];
            case 'edit-note':
                abort_unless(DB::table('learning_lesson_annotations')->where($identity)->where('id',$data['id'])->update(['body'=>$data['body']??null,'updated_at'=>now()]),404);
                return ['annotations'=>$this->annotations($identity)];
            case 'remove-note':
                abort_unless(DB::table('learning_lesson_annotations')->where($identity)->where('id',$data['id'])->delete(),404);
                return ['annotations'=>$this->annotations($identity)];
        }
        abort(422);
    }
}
