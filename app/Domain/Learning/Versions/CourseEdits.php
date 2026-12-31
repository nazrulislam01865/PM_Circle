<?php

namespace App\Domain\Learning\Versions;

use App\Http\Requests\Admin\SaveLearningCourseRequest;
use App\Models\LearningCourse;
use App\Models\LearningCourseEdit;
use App\Models\LearningCourseVersion;
use App\Models\User;
use App\Services\Learning\CourseAuthoring;
use App\Services\Learning\CourseSlugAllocator;
use App\Services\Learning\LessonImages;
use App\Support\Admin\CourseMasterData;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Facades\Validator;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;

/** Course library changes: saved privately, then published as one update, discarded, or turned into a new course. */
final class CourseEdits
{
    /** Course settings that take effect when they are saved. They change nothing a learner reads. */
    private const SETTINGS = ['sort_order', 'certificate_enabled', 'practice_enabled', 'practice_question_count', 'practice_duration_minutes', 'is_published'];

    public function __construct(private readonly CourseAuthoring $authoring, private readonly CourseVersions $versions) {}

    public static function pending(LearningCourse $course): ?LearningCourseEdit
    {
        return CourseVersions::available() ? LearningCourseEdit::query()->where('course_id', $course->id)->first() : null;
    }

    /** The course as its editor shows it: the live row with the saved changes on top. Never save this model. */
    public static function overlay(LearningCourse $course, ?LearningCourseEdit $edit = null): LearningCourse
    {
        $edit ??= self::pending($course);
        if ($edit === null) return $course;
        $copy = clone $course;
        $copy->forceFill(array_intersect_key($edit->payload, array_flip(CourseVersions::FIELDS)));

        return $copy;
    }

    /** Save changes that learners do not see yet. The caller holds the course row lock. */
    public function save(LearningCourse $course, array $data, User $user, ?string $cover, array $images, LessonImages $files): LearningCourseEdit
    {
        $this->versions->sync($course);
        $edit = self::pending($course);
        $previous = $edit->payload['lessons'] ?? $course->lessons ?? [];
        // Questions and links of a lesson that is not live yet travel with it until the update is published.
        $extras = array_map(fn (array $lesson): array => array_intersect_key($lesson, array_flip(['knowledge_checks', 'reference_links', 'resource_links'])), $data['lessons']);
        [$data] = $this->authoring->prepare($data, [...($course->lessons ?? []), ...$previous]);
        $data = $files->apply($data, $images, $previous, keep: true);
        $data = CourseRewriteCheck::hold($course, $data, $user);
        foreach ($extras as $index => $extra) {
            $data['lessons'][$index] += array_filter($extra);
        }
        $settings = array_intersect_key($data, array_flip(self::SETTINGS));
        if ($settings !== []) $course->update($settings);
        $payload = [...array_intersect_key($data, array_flip(CourseVersions::FIELDS)), 'cover_path' => $cover ?? $edit->payload['cover_path'] ?? $course->cover_path];

        return $this->keep($course, $payload, $user);
    }

    /** @return array<string, mixed> the state learners would see after publishing */
    public static function candidate(LearningCourse $course, LearningCourseEdit $edit): array
    {
        $live = CourseVersions::state($course);
        $state = [...$live, ...array_intersect_key($edit->payload, array_flip(CourseVersions::FIELDS))];
        foreach ($state['lessons'] as $index => $lesson) {
            if (! empty($lesson['uid']) && ! empty($lesson['knowledge_checks'])) {
                $state['questions'][$lesson['uid']] = [...($state['questions'][$lesson['uid']] ?? []), ...array_map(CourseVersions::question(...), $lesson['knowledge_checks'])];
            }
            unset($state['lessons'][$index]['knowledge_checks'], $state['lessons'][$index]['reference_links'], $state['lessons'][$index]['resource_links']);
        }

        return $state;
    }

    /** @param  array{note?: string|null, notify?: bool, override?: string|null}  $meta */
    public function publish(LearningCourse $course, User $user, string $revision, array $meta): LearningCourseVersion
    {
        return DB::transaction(function () use ($course, $user, $revision, $meta): LearningCourseVersion {
            $locked = LearningCourse::query()->whereKey($course->id)->lockForUpdate()->firstOrFail();
            $edit = LearningCourseEdit::query()->where('course_id', $locked->id)->lockForUpdate()->first();
            if ($edit === null) throw ValidationException::withMessages(['publish' => 'There are no unpublished changes.']);
            if (! hash_equals(self::revision($locked, $edit), $revision)) {
                throw ValidationException::withMessages(['publish' => 'The course changed while you were looking at this page. Check the list again, then publish.']);
            }
            $this->versions->sync($locked);
            $before = CourseVersions::state($locked);
            $payload = $edit->payload;
            $validated = Validator::make([...$payload, 'is_published' => true], SaveLearningCourseRequest::courseRules($locked, CourseMasterData::values([
                'course_category' => $locked->category, 'course_level' => $locked->level, 'course_access' => $locked->access_tier])));
            SaveLearningCourseRequest::validateRelationships($validated, $payload);
            if ($validated->fails()) throw ValidationException::withMessages(['publish' => 'This update cannot be published yet: '.$validated->errors()->first()]);
            [$data, $attachments] = $this->authoring->prepare($payload, $payload['lessons']);
            CourseContentReferences::apply($locked, $data, release: true);
            $locked->update([...$data, 'is_published' => true]);
            $this->authoring->attach($locked, $attachments);
            $version = $this->versions->publish($locked, $before, [...$meta, 'source' => 'library', 'user' => $user]);
            $edit->delete();
            self::audit($user, 'course_update_published', $locked->id);

            return $version;
        }, 3);
    }

    public static function discard(LearningCourse $course, User $user): void
    {
        DB::transaction(function () use ($course, $user): void {
            LearningCourse::query()->whereKey($course->id)->lockForUpdate()->firstOrFail();
            if (LearningCourseEdit::query()->where('course_id', $course->id)->delete() > 0) self::audit($user, 'course_update_discarded', $course->id);
        });
    }

    /** Bring an earlier version back as unpublished changes. Learners see it only after it is published again. */
    public function restore(LearningCourse $course, LearningCourseVersion $version, User $user): LearningCourseEdit
    {
        return DB::transaction(function () use ($course, $version, $user): LearningCourseEdit {
            $locked = LearningCourse::query()->whereKey($course->id)->lockForUpdate()->firstOrFail();
            $this->versions->sync($locked);
            $payload = array_intersect_key($version->snapshot, array_flip(CourseVersions::FIELDS));
            if ($payload['cover_path'] ?? null) {
                $payload['cover_path'] = Storage::disk('public')->exists($payload['cover_path']) ? $payload['cover_path'] : $locked->cover_path;
            }
            // Questions of a lesson that was removed since then come back with it.
            $live = array_filter(array_column($locked->lessons ?? [], 'uid'));
            foreach ($payload['lessons'] as $index => $lesson) {
                if (empty($lesson['uid']) || in_array($lesson['uid'], $live, true)) continue;
                $rows = DB::table('learning_course_questions')->where('course_id', $locked->id)->where('lesson_uid', $lesson['uid'])->orderByDesc('id')->get();
                $prompts = array_column($version->snapshot['questions'][$lesson['uid']] ?? [], 'prompt');
                $checks = $rows->filter(fn (object $row): bool => in_array($row->prompt, $prompts, true))->unique('prompt')->reverse()->map(fn (object $row): array => self::check($row))->values()->all();
                if ($checks !== []) $payload['lessons'][$index]['knowledge_checks'] = $checks;
            }

            // An older version brings back its text, not a name or level people did not sign up for.
            $payload = CourseRewriteCheck::hold($locked, $payload, null);

            return $this->keep($locked, $payload, $user);
        }, 3);
    }

    /** Keep the changes as a course of their own, unpublished, and leave the original as learners know it. */
    public function copyAsNew(LearningCourse $course, User $user, CourseSlugAllocator $slugs): LearningCourse
    {
        return DB::transaction(function () use ($course, $user, $slugs): LearningCourse {
            $locked = LearningCourse::query()->whereKey($course->id)->lockForUpdate()->firstOrFail();
            $edit = self::pending($locked);
            if ($edit === null) throw ValidationException::withMessages(['publish' => 'There are no unpublished changes.']);
            $payload = $edit->payload;
            $live = array_filter(array_column($locked->lessons ?? [], 'uid'));
            $title = (string) $payload['title'];
            if (mb_strtolower(trim($title)) === mb_strtolower(trim((string) $locked->title))) $title = mb_substr($title, 0, 170).' (new)';
            $base = rtrim(substr(Str::slug($title), 0, 90), '-') ?: 'course-'.Str::lower(Str::random(8));
            $slug = $slugs->available([$base])[$base] ?? $base.'-'.Str::lower(Str::random(6));
            foreach ($payload['lessons'] as $index => $lesson) {
                $uid = $lesson['uid'] ?? null;
                if ($uid && in_array($uid, $live, true)) {
                    $checks = DB::table('learning_course_questions')->where('course_id', $locked->id)->where('lesson_uid', $uid)->where('is_published', true)->orderBy('id')->get()->map(fn (object $row): array => self::check($row))->all();
                    $links = DB::table('learning_course_resources')->where('course_id', $locked->id)->where('lesson_uid', $uid)->where('is_published', true)->whereIn('kind', ['reference', 'link'])->orderBy('id')->get(['kind', 'title', 'description', 'url']);
                    $row = fn (object $link): array => ['title' => $link->title, 'description' => $link->description, 'url' => $link->url];
                    $payload['lessons'][$index] += array_filter(['knowledge_checks' => $checks, 'reference_links' => $links->where('kind', 'reference')->map($row)->values()->all(), 'resource_links' => $links->where('kind', 'link')->map($row)->values()->all()]);
                }
                unset($payload['lessons'][$index]['uid']);
                if (! empty($lesson['image_path'])) $payload['lessons'][$index]['image_path'] = self::copyFile('local', $lesson['image_path']);
            }
            [$data, $attachments] = $this->authoring->prepare($payload);
            $copy = LearningCourse::query()->create([...$data, 'title' => $title, 'slug' => $slug, 'is_published' => false, 'created_by' => $user->id,
                'cover_path' => ! empty($payload['cover_path']) ? self::copyFile('public', $payload['cover_path']) : null]);
            $copy->update(self::copyMedia($locked->id, $copy->id, $data));
            $this->authoring->attach($copy, $attachments);
            $edit->delete();
            self::audit($user, 'course_saved_as_new', $copy->id);

            return $copy;
        }, 3);
    }

    /** Changes whenever the saved edits or the live course do, so nobody publishes something they have not seen. */
    public static function revision(LearningCourse $course, LearningCourseEdit $edit): string
    {
        return hash('sha256', $edit->id.'|'.json_encode($edit->payload, JSON_THROW_ON_ERROR).'|'.CourseVersions::number($course).'|'.json_encode($course->only(CourseVersions::FIELDS), JSON_THROW_ON_ERROR));
    }

    private function keep(LearningCourse $course, array $payload, User $user): LearningCourseEdit
    {
        return LearningCourseEdit::query()->updateOrCreate(['course_id' => $course->id], ['payload' => $payload, 'updated_by' => $user->id,
            'base_version' => self::pending($course)->base_version ?? CourseVersions::number($course)]);
    }

    /** A stored question in the shape the course editor sends for a new lesson. */
    private static function check(object $row): array
    {
        $json = fn (?string $value): ?array => $value === null ? null : json_decode($value, true);

        return array_filter(['kind' => $row->kind, 'question_type' => $row->question_type, 'difficulty' => $row->difficulty, 'prompt' => $row->prompt, 'options' => $json($row->options),
            'correct_option' => $row->correct_option, 'explanation' => $row->explanation, 'incorrect_feedback' => $row->incorrect_feedback, 'option_explanations' => $json($row->option_explanations),
            'revisit_section_order' => $row->revisit_section_order, 'scenario_text' => $row->scenario_text, 'scenario_video_url' => $row->scenario_video_url], fn (mixed $value): bool => $value !== null);
    }

    private static function copyFile(string $disk, string $path): ?string
    {
        $target = dirname($path).'/'.Str::random(40).'.'.pathinfo($path, PATHINFO_EXTENSION);

        return Storage::disk($disk)->exists($path) && Storage::disk($disk)->copy($path, $target) ? $target : null;
    }

    /** Pictures inside the text belong to one course, so the new course gets its own files. */
    private static function copyMedia(int $from, int $to, array $data): array
    {
        $disk = Storage::disk('local');
        $copied = array_intersect_key($data, array_flip(['overview', 'summary', 'lessons', 'presentation']));
        array_walk_recursive($copied, function (mixed &$value) use ($disk, $from, $to): void {
            if (! is_string($value) || ! str_contains($value, "/learning/editor-media/{$from}/")) return;
            $value = preg_replace_callback("~/learning/editor-media/{$from}/(public|lesson)/([A-Za-z0-9]{40}\.(?:jpg|jpeg|png|webp))~", function (array $match) use ($disk, $from, $to): string {
                $source = "learning/editor-media/{$from}/{$match[1]}/{$match[2]}";
                $target = "learning/editor-media/{$to}/{$match[1]}/{$match[2]}";
                if ($disk->exists($source) && ! $disk->exists($target)) $disk->copy($source, $target);

                return "/learning/editor-media/{$to}/{$match[1]}/{$match[2]}";
            }, $value) ?? $value;
        });

        return $copied;
    }

    public static function audit(User $user, string $event, int $subject): void
    {
        DB::table('activity_audit_events')->insert(['actor_id' => $user->id, 'member_id' => $user->id, 'event' => $event, 'subject_id' => $subject, 'occurred_at' => now()]);
    }
}
