<?php

namespace App\Services\Learning;

use App\Http\Requests\Admin\SaveLearningCourseRequest;
use App\Models\LearningCourse;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Validator;
use Illuminate\Validation\ValidationException;

final class CourseDraftReview
{
    public function __construct(private CourseAuthoring $authoring) {}

    public function payload(LearningCourse $course): array
    {
        $questions = $course->questions()->whereIn('lesson_uid', array_column($course->lessons ?? [], 'uid'))->where('is_published', true)->orderBy('id')->get()->groupBy('lesson_uid');
        $resources = $course->resources()->whereIn('lesson_uid', array_column($course->lessons ?? [], 'uid'))
            ->where(fn ($query) => $query->where('kind', 'file')->orWhere(fn ($links) => $links->whereIn('kind', ['link', 'reference'])->where('is_published', true)))
            ->orderBy('id')->get(['id', 'lesson_uid', 'title', 'url', 'description', 'kind', 'original_name', 'is_published', 'updated_at']);
        $links = $resources->whereIn('kind', ['link', 'reference'])->groupBy('lesson_uid');
        $data = $course->only(['title', 'summary', 'overview', 'category', 'level', 'minutes', 'access_tier', 'certificate_enabled', 'sort_order', 'practice_enabled', 'practice_question_count', 'practice_duration_minutes', 'objectives', 'outline', 'lessons']);
        $data['presentation'] = $course->presentationData();
        $data['is_published'] = false;
        // Include existing document IDs and versions in the draft revision. Retrying a saved
        // upload with an old revision must not create duplicate resource records.
        $data['draft_documents_state'] = $resources->where('kind', 'file')->map(fn ($row) => $row->only(['id', 'lesson_uid', 'title', 'description', 'original_name', 'is_published', 'updated_at']))->values()->all();
        foreach ($data['lessons'] as &$lesson) {
            $lesson['knowledge_checks'] = ($questions->get($lesson['uid']) ?? collect())->map(function ($row) {
                $question = $row->only(['kind', 'difficulty', 'question_type', 'prompt', 'options', 'correct_option', 'explanation', 'incorrect_feedback', 'option_explanations', 'revisit_section_order', 'scenario_text', 'scenario_video_url']);
                if (trim((string) $row->scenario_text) !== '' || trim((string) $row->scenario_video_url) !== '') {
                    $question['kind'] = 'scenario';
                }
                return $question;
            })->values()->all();
            $lesson['reference_links'] = ($links->get($lesson['uid']) ?? collect())->where('kind', 'reference')->map(fn ($row) => $row->only(['title', 'url', 'description']))->values()->all();
            $lesson['resource_links'] = ($links->get($lesson['uid']) ?? collect())->where('kind', 'link')->map(fn ($row) => $row->only(['title', 'url', 'description']))->values()->all();
        }
        unset($lesson);
        return $data;
    }

    public function fingerprint(array $payload): string
    {
        return hash('sha256', json_encode($payload, JSON_THROW_ON_ERROR | JSON_UNESCAPED_UNICODE));
    }

    public function stats(array $data): array
    {
        return [
            'modules' => count($data['outline']),
            'lessons' => count($data['lessons']),
            'practiceScenarios' => count(array_filter(array_column($data['lessons'], 'practice_scenario'))),
            'readingSections' => array_sum(array_map(fn ($lesson) => count($lesson['reading_sections'] ?? []), $data['lessons'])),
            'takeaways' => array_sum(array_map(fn ($lesson) => isset($lesson['takeaway_rows']) ? count($lesson['takeaway_rows']) : count(array_filter(array_intersect_key($lesson, array_flip(['takeaway', 'example', 'application', 'when_to_apply'])))), $data['lessons'])),
            'lessonQa' => array_sum(array_map(fn ($lesson) => count($lesson['faq'] ?? []), $data['lessons'])),
            'glossary' => array_sum(array_map(fn ($lesson) => count($lesson['glossary'] ?? []), $data['lessons'])),
            'cueCards' => array_sum(array_map(fn ($lesson) => count($lesson['cue_cards'] ?? []), $data['lessons'])),
            'questions' => array_sum(array_map(fn ($lesson) => count($lesson['knowledge_checks'] ?? []), $data['lessons'])),
            'references' => array_sum(array_map(fn ($lesson) => (isset($lesson['reference_citations']) ? count($lesson['reference_citations']) : (empty($lesson['references']) ? 0 : 1)) + count($lesson['reference_links'] ?? []), $data['lessons'])),
        ];
    }

    public function verify(LearningCourse $course, array $data): void
    {
        $this->verifyVideo($data);
        $choices = \App\Support\Admin\CourseMasterData::values([
            'course_level' => $course->level,
        ]);
        $validator = Validator::make($data, SaveLearningCourseRequest::courseRules($course, $choices));
        SaveLearningCourseRequest::validateRelationships($validator, $data);
        $validator->validate();
    }

    private function verifyVideo(array $data): void
    {
        foreach ($data['lessons'] as $i => $lesson) {
            if (empty($lesson['video_url']) && (! empty($lesson['video_seconds']) || ! empty($lesson['transcript']))) {
                throw ValidationException::withMessages(["lessons.{$i}.video_url" => 'Video duration and transcript require a video URL.']);
            }
        }
    }

    public function ensureEditable(LearningCourse $course): void
    {
        if ($course->archived_at || $course->is_published || DB::table('learning_demo_course_enrollments')->where('course_slug', $course->slug)->exists() || DB::table('learning_course_lesson_progress')->where('course_id', $course->id)->exists() || DB::table('learning_course_practice_attempts')->where('course_id', $course->id)->exists()) {
            throw ValidationException::withMessages(['course' => 'This course is no longer an unused draft. Use the regular course editor.']);
        }
    }

    public function save(LearningCourse $course, array $data): void
    {
        $this->verifyVideo($data);
        $data['is_published'] = false;
        [$data, $attachments] = $this->authoring->prepare($data, $course->lessons ?? [], true);
        $previousLessons = collect($course->lessons ?? [])->keyBy('uid');
        $removed = $previousLessons->keys()->diff(array_column($data['lessons'], 'uid'))->filter()->values()->all();
        if ($removed && $course->resources()->whereIn('lesson_uid', $removed)->where('kind', 'file')->exists()) {
            throw ValidationException::withMessages(['lessons' => 'Move uploaded lesson documents before removing the lesson.']);
        }
        // Retain uploaded files and unpublished questions when the module or lesson is renamed.
        foreach ($data['lessons'] as $lesson) {
            $previous = $previousLessons->get($lesson['uid']);
            if (! $previous || empty($lesson['module_id'])) continue;
            if (($previous['section_title'] ?? null) !== $lesson['section_title'] || ($previous['topic_title'] ?? null) !== $lesson['topic_title']) {
                $course->questions()->where('lesson_uid', $lesson['uid'])->update(['section_title' => $lesson['section_title'], 'topic_title' => $lesson['topic_title']]);
            }
            if (($previous['section_title'] ?? null) !== $lesson['section_title']) {
                $course->resources()->where('lesson_uid', $lesson['uid'])->update(['section_title' => $lesson['section_title']]);
            }
        }
        // Imported draft content has no learner history. Preserve existing row IDs where possible;
        // archive removed items instead of deleting records. Never touch document attachments.
        $questions = $course->questions()->whereIn('lesson_uid', array_column($course->lessons ?? [], 'uid'))->where('is_published', true)->orderBy('id')->get()->groupBy('lesson_uid');
        $links = $course->resources()->whereIn('lesson_uid', array_column($course->lessons ?? [], 'uid'))->whereIn('kind', ['link', 'reference'])->where('is_published', true)->orderBy('id')->get()->groupBy('lesson_uid');
        $pending = [];
        $keepQuestions = [];
        $keepLinks = [];
        foreach ($attachments as $lesson) {
            $new = [...$lesson, 'questions' => [], 'links' => []];
            foreach ($lesson['questions'] as $index => $question) {
                $question = QuestionAnswers::prepare($question);
                $row = $questions->get($lesson['uid'])?->get($index);
                if ($row) {
                    $row->fill([...$question, 'section_title' => $lesson['section'], 'topic_title' => $lesson['topic']]);
                    if ($row->isDirty()) $row->save();
                    $keepQuestions[] = $row->id;
                } else $new['questions'][] = $question;
            }
            $linkPositions = [];
            foreach ($lesson['links'] as $link) {
                $kind = $link['kind'];
                $index = $linkPositions[$kind] ?? 0;
                $linkPositions[$kind] = $index + 1;
                $row = $links->get($lesson['uid'])?->where('kind', $kind)->values()->get($index);
                if ($row) {
                    $row->fill([...$link, 'section_title' => $lesson['section']]);
                    if ($row->isDirty()) $row->save();
                    $keepLinks[] = $row->id;
                } else $new['links'][] = $link;
            }
            $pending[] = $new;
        }
        $removeQuestions = $questions->flatten(1)->pluck('id')->diff($keepQuestions)->all();
        $removeLinks = $links->flatten(1)->pluck('id')->diff($keepLinks)->all();
        if ($removeQuestions) $course->questions()->whereIn('id', $removeQuestions)->update(['is_published' => false]);
        if ($removeLinks) $course->resources()->whereIn('id', $removeLinks)->update(['is_published' => false]);
        $course->update($data);
        $this->authoring->attach($course, $pending);
    }
}
