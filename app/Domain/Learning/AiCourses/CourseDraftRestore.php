<?php

namespace App\Domain\Learning\AiCourses;

use App\Domain\Learning\Versions\CourseEdits;
use App\Models\AiCourseCoverImage;
use App\Models\AiCourseDraft;
use App\Models\AiCourseJob;
use App\Models\AiCourseLesson;
use App\Models\AiCourseRelease;
use App\Models\User;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;

/** Undo unpublished changes, bring an earlier version back, or keep the changes as a new course. Learners see none of it until a publish. */
final class CourseDraftRestore
{
    /** Back to what learners see now. */
    public function discard(AiCourseDraft $draft, User $user): void
    {
        DB::transaction(function () use ($draft, $user): void {
            $locked = $this->lock($draft);
            $release = $locked->releases()->orderByDesc('revision')->first() ?? throw ValidationException::withMessages(['draft' => 'This course has not been published yet.']);
            $this->load($locked, $release);
            $locked->forceFill(['stage' => 'published', 'step' => 4, 'published_release_id' => $release->id, 'approved_by' => $release->published_by, 'approved_at' => $release->created_at,
                'confirm_facts_at' => $release->created_at, 'confirm_learner_at' => $release->created_at])->save();
            app(CourseStructureCheck::class)->run($locked);
            CourseEdits::audit($user, 'ai_course_changes_discarded', $locked->id);
        }, 3);
    }

    /** An earlier version becomes the unpublished changes of this draft. It was approved before, so its lessons stay reviewed. */
    public function restore(AiCourseDraft $draft, AiCourseRelease $release, User $user): void
    {
        DB::transaction(function () use ($draft, $release, $user): void {
            $locked = $this->lock($draft);
            $this->load($locked, $release);
            $passing = app(CourseStructureCheck::class)->run($locked)['passing'];
            $locked->forceFill(['stage' => $passing ? 'in_review' : 'lessons', 'step' => 4, 'approved_by' => null, 'approved_at' => null, 'confirm_facts_at' => null, 'confirm_learner_at' => null])->save();
            CourseEdits::audit($user, 'ai_course_version_restored', $release->id);
        }, 3);
    }

    /** The changes move to a course of their own; the original draft goes back to what learners see. */
    public function copyAsNew(AiCourseDraft $draft, User $user): AiCourseDraft
    {
        $copy = DB::transaction(function () use ($draft, $user): AiCourseDraft {
            $locked = $this->lock($draft);
            $published = $locked->releases()->orderByDesc('revision')->value('title');
            $copy = $locked->replicate(['uuid', 'learning_course_id', 'published_release_id', 'approved_by', 'approved_at', 'confirm_facts_at', 'confirm_learner_at', 'qa', 'cover_request_id']);
            $copy->forceFill(['uuid' => (string) Str::uuid(), 'created_by' => $user->id, 'stage' => 'lessons', 'step' => 3,
                'title' => mb_strtolower($locked->title) === mb_strtolower((string) $published) ? mb_substr($locked->title, 0, 94).' (new)' : $locked->title,
                'cover_status' => 'missing', 'cover_image_path' => null, 'cover_attempt' => null, 'cover_error_code' => null, 'cover_source_hash' => null, 'cover_required' => false])->save();
            foreach ($locked->lessons()->get() as $lesson) {
                $content = $lesson->content;
                foreach ($content['blocks'] ?? [] as $index => $block) {
                    $content['blocks'][$index]['text'] = $this->copyPictures((string) ($block['text'] ?? ''), $locked->id, $copy->id);
                }
                $lesson->replicate(['uid'])->forceFill(['uid' => (string) Str::uuid(), 'draft_id' => $copy->id, 'content' => $content, 'reviewed_at' => null, 'reviewed_by' => null])->save();
            }
            if ($locked->cover_image_path !== null && Storage::disk('local')->exists($locked->cover_image_path)) {
                $attempt = (string) Str::uuid();
                $path = CourseCoverHistory::path($copy->id, $attempt);
                if (Storage::disk('local')->copy($locked->cover_image_path, $path)) {
                    $copy->forceFill(['cover_required' => $locked->cover_required, 'cover_status' => 'ready', 'cover_image_path' => $path, 'cover_attempt' => $attempt, 'cover_source_hash' => CourseCoverWorkflow::fingerprint($copy)])->save();
                    if (CourseCoverHistory::available()) {
                        AiCourseCoverImage::query()->create(['draft_id' => $copy->id, 'attempt' => $attempt, 'prompt' => $copy->brief['cover_prompt'] ?? null, 'ready_at' => now()]);
                    }
                }
            }
            app(CourseStructureCheck::class)->run($copy);
            CourseEdits::audit($user, 'ai_course_saved_as_new', $copy->id);

            return $copy;
        }, 3);
        $this->discard($draft, $user);

        return $copy;
    }

    private function lock(AiCourseDraft $draft): AiCourseDraft
    {
        $locked = AiCourseDraft::query()->whereKey($draft->id)->lockForUpdate()->firstOrFail();
        if (LessonPictures::pending($locked->id) || in_array(CourseCoverWorkflow::state($locked), ['queued', 'running'], true)
            || AiCourseJob::query()->where('draft_id', $locked->id)->whereIn('status', ['queued', 'running'])->exists()) {
            throw ValidationException::withMessages(['draft' => 'AI is still working on this course. Wait until it is finished, then try again.']);
        }

        return $locked;
    }

    private function load(AiCourseDraft $draft, AiCourseRelease $release): void
    {
        $snapshot = $release->snapshot;
        $draft->forceFill(['title' => $release->title, 'tier' => $release->tier, 'level' => $release->level, 'topic' => $snapshot['topic'] ?? $draft->topic,
            'audience' => $snapshot['audience'] ?? $draft->audience, 'blurb' => $snapshot['blurb'] ?? $draft->blurb,
            'brief' => [...($snapshot['brief'] ?? $draft->brief ?? []), 'category' => $snapshot['category'] ?? $draft->brief['category'] ?? null]]);
        // An older version brings back its text, not a name or level people did not sign up for.
        $draft->forceFill(CourseBriefService::hold($draft, $draft->only(['title', 'level', 'tier']), null));
        $lessons = array_values($snapshot['lessons'] ?? []);
        AiCourseLesson::query()->where('draft_id', $draft->id)->whereNotIn('uid', array_column($lessons, 'uid'))->delete();
        foreach ($lessons as $index => $lesson) {
            AiCourseLesson::query()->updateOrCreate(['draft_id' => $draft->id, 'uid' => $lesson['uid']], ['position' => $index + 1, 'title' => $lesson['title'], 'module' => $lesson['module'],
                'outcome' => $lesson['outcome'], 'minutes' => $lesson['minutes'], 'content' => $lesson['content'], 'starter' => null, 'reviewed_at' => $release->created_at, 'reviewed_by' => $release->published_by]);
        }
        $this->cover($draft, $release);
        $draft->save();
        $draft->unsetRelation('lessons');
    }

    /** The cover of that version, found by its file: versions are private copies of what was published. */
    private function cover(AiCourseDraft $draft, AiCourseRelease $release): void
    {
        $path = $release->snapshot['cover_path'] ?? null;
        $digest = $release->snapshot['cover_digest'] ?? ($path && Storage::disk('public')->exists($path) ? hash('sha256', (string) Storage::disk('public')->get($path)) : null);
        $rows = $digest && CourseCoverHistory::available() ? AiCourseCoverImage::query()->where('draft_id', $draft->id)->whereNotNull('ready_at')->orderByDesc('id')->get() : collect();
        $match = null;
        foreach ($rows as $row) {
            $file = CourseCoverHistory::path($draft->id, $row->attempt);
            if (Storage::disk('local')->exists($file) && hash('sha256', (string) Storage::disk('local')->get($file)) === $digest) {
                $match = $row;
                break;
            }
        }
        if ($match !== null) {
            $draft->forceFill(['cover_required' => true, 'cover_image_path' => CourseCoverHistory::path($draft->id, $match->attempt), 'cover_attempt' => $match->attempt, 'cover_request_id' => $match->request_id]);
        }
        if ($draft->cover_image_path !== null && Storage::disk('local')->exists($draft->cover_image_path)) {
            $draft->forceFill(['cover_status' => 'ready', 'cover_error_code' => null, 'cover_source_hash' => CourseCoverWorkflow::fingerprint($draft)]);
        } elseif ($digest === null) {
            $draft->forceFill(['cover_required' => false, 'cover_status' => 'missing', 'cover_image_path' => null, 'cover_attempt' => null, 'cover_error_code' => null, 'cover_source_hash' => null]);
        }
    }

    private function copyPictures(string $text, int $from, int $to): string
    {
        return preg_replace_callback("~/admin/learning/ai-courses/{$from}/media/(".LessonPictures::FILENAME.')~', function (array $match) use ($from, $to): string {
            $disk = Storage::disk('local');
            [$source, $target] = [LessonPictures::directory($from).'/'.$match[1], LessonPictures::directory($to).'/'.$match[1]];
            if ($disk->exists($source) && ! $disk->exists($target)) $disk->copy($source, $target);

            return "/admin/learning/ai-courses/{$to}/media/{$match[1]}";
        }, $text) ?? $text;
    }
}
