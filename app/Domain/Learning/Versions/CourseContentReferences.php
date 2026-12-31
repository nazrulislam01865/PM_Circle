<?php

namespace App\Domain\Learning\Versions;

use App\Models\LearningCourse;
use Illuminate\Validation\ValidationException;

/** Keeps questions and files attached to the right lesson when the lessons or modules of a course change. */
final class CourseContentReferences
{
    /** @param  bool  $release  a published update: content of removed lessons is hidden instead of blocking the update */
    public static function apply(LearningCourse $course, array $data, bool $release = false): void
    {
        self::outline($course, $data, $release);
        self::lessons($course, $data, $release);
    }

    /** Lesson content follows its lesson. Safe for every kind of course. */
    public static function lessons(LearningCourse $course, array $data, bool $release = false): void
    {
        $oldIds = array_filter(array_column($course->lessons ?? [], 'uid'));
        $removedIds = array_values(array_diff($oldIds, array_column($data['lessons'], 'uid')));
        if ($removedIds && $release) {
            $course->resources()->whereIn('lesson_uid', $removedIds)->update(['is_published' => false]);
            $course->questions()->whereIn('lesson_uid', $removedIds)->update(['is_published' => false]);
        } elseif ($removedIds && ($course->resources()->whereIn('lesson_uid', $removedIds)->exists() || $course->questions()->whereIn('lesson_uid', $removedIds)->exists())) {
            throw ValidationException::withMessages(['lessons' => 'Move attached documents and questions before removing this lesson.']);
        }
        $moduleMode = self::byLesson($data, $release);
        // Explicit lesson documents remain attached when a lecture is moved to another topic.
        $oldLessons = collect($course->lessons ?? [])->keyBy('uid');
        foreach ($data['lessons'] as $lesson) {
            $previous = $oldLessons->get($lesson['uid']);
            if ($previous && (($previous['section_title'] ?? null) !== ($lesson['section_title'] ?? null) || ($previous['topic_title'] ?? null) !== ($lesson['topic_title'] ?? null))) {
                if ($moduleMode) {
                    // The lesson UUID is the attachment identity. Only update its legacy display labels.
                    $course->questions()->where('lesson_uid', $lesson['uid'])->update([
                        'section_title' => $lesson['section_title'] ?? null, 'topic_title' => $lesson['topic_title'] ?? null,
                    ]);
                } elseif ($course->questions()->where('lesson_uid', $lesson['uid'])->exists()) {
                    throw ValidationException::withMessages(['lessons' => 'Reassign lesson questions before changing this lesson’s section or topic.']);
                }
            }
            if ($previous && ($previous['section_title'] ?? null) !== ($lesson['section_title'] ?? null)
                && ! empty($lesson['section_title'])) {
                $course->resources()->where('lesson_uid', $lesson['uid'])->update(['section_title' => $lesson['section_title']]);
            }
        }
    }

    private static function outline(LearningCourse $course, array $data, bool $release): void
    {
        $moduleMode = self::byLesson($data, $release);
        $oldOutline = collect($course->outline ?? [])->keyBy('title');
        $newOutline = collect($data['outline'])->keyBy('title');
        foreach ($oldOutline as $title => $section) {
            if (! $newOutline->has($title) && ($course->questions()->where('section_title', $title)->when($moduleMode, fn ($query) => $query->whereNull('lesson_uid'))->exists() || $course->resources()->where('section_title', $title)->when($moduleMode, fn ($query) => $query->whereNull('lesson_uid'))->exists())) {
                throw ValidationException::withMessages(['outline' => 'Move questions and resources from the removed or renamed section before saving.']);
            }
            $removedTopics = array_diff($section['topics'] ?? [], $newOutline->get($title)['topics'] ?? []);
            if ($removedTopics && $course->questions()->where('section_title', $title)->whereIn('topic_title', $removedTopics)->when($moduleMode, fn ($query) => $query->whereNull('lesson_uid'))->exists()) {
                throw ValidationException::withMessages(['outline' => 'Move practice questions to another topic before removing or renaming this topic.']);
            }
        }
    }

    private static function byLesson(array $data, bool $release): bool
    {
        return $release || collect($data['outline'])->every(fn ($module) => ! empty($module['module_id']));
    }
}
