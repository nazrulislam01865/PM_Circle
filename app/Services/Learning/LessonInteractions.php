<?php

namespace App\Services\Learning;

use App\Domain\Community\Services\PostCheckPolicy;
use App\Jobs\CheckLessonContribution;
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
        return hash('sha256', json_encode([...$question->only(['prompt','options','correct_option','explanation','scenario_text','scenario_video_url']), ...array_filter($question->only(['incorrect_feedback','revisit_section_order']), fn ($value) => $value !== null)], JSON_THROW_ON_ERROR));
    }

    public function feedback(LearningCourseQuestion $question, string $option): array
    {
        return ['selected' => $option, 'correct' => $question->correct_option === $option, 'correctOption' => $question->correct_option, 'explanation' => $question->correct_option !== $option ? ($question->incorrect_feedback ?: $question->explanation) : $question->explanation, 'revisitSectionOrder' => $question->revisit_section_order];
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
        return ['cards' => $cards, 'cueState' => (object) $cues, 'checked' => (object) $this->checked($user, $course, $lesson, $questions), 'annotations' => $this->annotations($identity), 'discussion' => $this->discussion($user, $course, $lesson), 'reviews' => $this->reviews($user, $course, $lesson)];
    }

    private function annotations(array $identity): array
    {
        return DB::table('learning_lesson_annotations')->where($identity)->orderBy('id')->get(['id','kind','start_offset','quote','body','comment_id'])->map(fn ($row) => ['id' => $row->id, 'kind' => $row->kind, 'start' => $row->start_offset, 'quote' => $row->quote, 'body' => $row->body, 'commentId' => $row->comment_id])->all();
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
        $items = $rows->take(50)->map(fn ($row) => ['id'=>$row->id,'parent'=>$row->parent_id,'author'=>$row->name ?? 'Member','own'=>(int)$row->user_id === (int)$user->id,'body'=>$row->body,'status'=>$row->status,'createdAt'=>\Illuminate\Support\Carbon::parse($row->created_at)->toIso8601String()])->values()->all();
        return ['items'=>$items,'count'=>$count,'next'=>$rows->count()>50 ? $items[49]['id'] : null, ...$this->recommendation($user,$course,$lesson)];
    }

    public function reviews(User $user, LearningCourse $course, array $lesson, int $after = 0): array
    {
        $query = DB::table('learning_lesson_reviews')->where($this->scope($course,$lesson));
        // Ratings themselves are safe to publish; unapproved review text stays private.
        $stats = (clone $query)->selectRaw('count(*) as total, avg(rating) as average')->first();
        $own = (clone $query)->where('user_id',$user->id)->first(['id','rating','body','status']);
        $rows = $query->where('learning_lesson_reviews.id','>',$after)->join('users','users.id','=','learning_lesson_reviews.user_id')->orderBy('learning_lesson_reviews.id')->limit(51)->get(['learning_lesson_reviews.*','users.name']);
        $items = $rows->take(50)->map(fn ($row) => ['id'=>$row->id,'rating'=>(int)$row->rating,'body'=>$row->status==='approved'||(int)$row->user_id===(int)$user->id?$row->body:null,'status'=>(int)$row->user_id===(int)$user->id?$row->status:'approved','author'=>$row->name,'own'=>(int)$row->user_id===(int)$user->id])->values()->all();
        return ['items'=>$items,'count'=>(int)$stats->total,'average'=>$stats->average === null ? null : round((float)$stats->average,1),'own'=>$own,'next'=>$rows->count()>50 ? $items[49]['id'] : null];
    }

    public function act(User $user, LearningCourse $course, array $lesson, array $data): array
    {
        $identity = $this->identity($user, $course, $lesson);
        $scope = $this->scope($course, $lesson);
        $memberScope = [...$scope,'user_id'=>$user->id];
        switch ($data['action']) {
            case 'discussion': return $this->discussion($user,$course,$lesson,(int)($data['after']??0),$data['focus']??null);
            case 'reviews': return $this->reviews($user,$course,$lesson,(int)($data['after']??0));
            case 'cue':
                abort_unless(in_array($data['card'], array_column($this->cards($lesson),'key'),true),404);
                $card = [...$identity,'card_key'=>$data['card']];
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
                $id = DB::table('learning_lesson_comments')->insertGetId([...$memberScope,'parent_id'=>$parent,'body'=>$data['body'],'status'=>'pending','version'=>$version,'created_at'=>now(),'updated_at'=>now()]);
                $this->dispatch('comment',$id,$version);
                return $this->discussion($user,$course,$lesson,0,$id);
            case 'review':
                app(PostCheckPolicy::class)->assertCanContribute($user->id);
                $version=(string) Str::uuid();
                $body=$data['body']??null;
                DB::table('learning_lesson_reviews')->upsert([[...$memberScope,'rating'=>$data['rating'],'body'=>$body,'status'=>blank($body)?'approved':'pending','version'=>$version,'created_at'=>now(),'updated_at'=>now()]],['course_id','lesson_ref','user_id'],['rating','body','status','version','updated_at']);
                $id=DB::table('learning_lesson_reviews')->where($memberScope)->value('id');
                if (!blank($body)) $this->dispatch('review',$id,$version);
                return $this->reviews($user,$course,$lesson);
            case 'retry':
                app(PostCheckPolicy::class)->assertCanContribute($user->id);
                $table=$data['kind']==='comment'?'learning_lesson_comments':'learning_lesson_reviews';
                $version=(string)Str::uuid();
                $updated=DB::table($table)->where($memberScope)->where('id',$data['id'])->where('status','error')->update(['status'=>'pending','version'=>$version,'updated_at'=>now()]);
                abort_unless($updated,409);
                $this->dispatch($data['kind'],$data['id'],$version);
                return $data['kind']==='comment'?$this->discussion($user,$course,$lesson,0,$data['id']):$this->reviews($user,$course,$lesson);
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

    private function dispatch(string $kind, int $id, string $version): void
    {
        try {
            CheckLessonContribution::dispatch($kind,$id,$version)->onQueue(config('pm-ai.post_check_queue','ai-editorial'));
        } catch (\Throwable) {
            DB::table($kind==='comment'?'learning_lesson_comments':'learning_lesson_reviews')->where('id',$id)->where('version',$version)->where('status','pending')->update(['status'=>'error','updated_at'=>now()]);
        }
    }
}
