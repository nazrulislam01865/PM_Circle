<?php

namespace App\Services\Learning;

use App\Models\LearningCourse;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

/** Persist new lesson attachments in the existing question and resource banks. */
final class CourseAuthoring
{
    public function prepare(array $data, array $existingLessons = [], bool $matchSourceIds = false): array
    {
        $existing = array_filter(array_column($existingLessons, 'uid'));
        $bySourceId = [];
        foreach ($existingLessons as $saved) {
            if (! empty($saved['lesson_id']) && ! empty($saved['uid'])) $bySourceId[$saved['lesson_id']] = $saved['uid'];
        }
        $attachments = [];
        $used = [];
        foreach ($data['lessons'] as &$lesson) {
            if (! in_array($lesson['uid'] ?? null, $existing, true)) {
                $lesson['uid'] = $matchSourceIds && empty($lesson['uid']) && isset($lesson['lesson_id'], $bySourceId[$lesson['lesson_id']])
                    ? $bySourceId[$lesson['lesson_id']] : (string) Str::uuid();
            }
            if (isset($used[$lesson['uid']])) {
                throw \Illuminate\Validation\ValidationException::withMessages(['lessons' => 'A lesson cannot be assigned more than once.']);
            }
            $used[$lesson['uid']] = true;
            $attachments[] = [
                'uid' => $lesson['uid'],
                'section' => $lesson['section_title'] ?? null,
                'topic' => $lesson['topic_title'] ?? null,
                'questions' => $lesson['knowledge_checks'] ?? [],
                'links' => [...array_map(fn ($link) => [...$link, 'kind' => 'reference'], $lesson['reference_links'] ?? []), ...array_map(fn ($link) => [...$link, 'kind' => 'link'], $lesson['resource_links'] ?? [])],
            ];
            // Answers belong in the question bank, not the learner-facing lesson JSON.
            unset($lesson['knowledge_checks'], $lesson['reference_links'], $lesson['resource_links']);
        }
        unset($lesson);
        if (isset($data['presentation'])) {
            $data['presentation'] = array_replace(['tags' => [], 'faq' => [], 'practice_examples' => []], $data['presentation']);
            $data['presentation']['practice_examples'] = PublicPracticeExamples::prepare($data['presentation']['practice_examples']);
        }
        return [$data, $attachments];
    }

    /** Caller holds the course transaction (and locks existing courses). */
    public function attach(LearningCourse $course, array $attachments): void
    {
        $questions = [];
        $links = [];
        $now = now();
        foreach ($attachments as $lesson) {
            foreach ($lesson['questions'] as $question) {
                $question = QuestionAnswers::prepare($question);
                $questions[] = [
                    'course_id' => $course->id,
                    'lesson_uid' => $lesson['uid'],
                    'section_title' => $lesson['section'],
                    'topic_title' => $lesson['topic'],
                    'code' => (string) Str::uuid(),
                    'kind' => $question['kind'],
                    'question_type' => $question['question_type'],
                    'difficulty' => $question['difficulty'],
                    'prompt' => $question['prompt'],
                    'options' => json_encode($question['options'], JSON_THROW_ON_ERROR | JSON_UNESCAPED_UNICODE),
                    'correct_option' => $question['correct_option'],
                    'explanation' => $question['explanation'] ?? null,
                    'incorrect_feedback' => $question['incorrect_feedback'] ?? null,
                    'option_explanations' => isset($question['option_explanations']) ? json_encode($question['option_explanations'], JSON_THROW_ON_ERROR | JSON_UNESCAPED_UNICODE) : null,
                    'revisit_section_order' => $question['revisit_section_order'] ?? null,
                    'scenario_text' => $question['scenario_text'] ?? null,
                    'scenario_video_url' => $question['scenario_video_url'] ?? null,
                    // Draft courses remain inaccessible until an administrator publishes them.
                    'is_published' => true,
                    'created_at' => $now,
                    'updated_at' => $now,
                ];
            }
            foreach ($lesson['links'] as $link) {
                $links[] = [
                    'course_id' => $course->id,
                    'lesson_uid' => $lesson['uid'],
                    'section_title' => $lesson['section'],
                    'title' => $link['title'],
                    'description' => $link['description'] ?? null,
                    'kind' => $link['kind'],
                    'url' => $link['url'],
                    'is_published' => true,
                    'created_at' => $now,
                    'updated_at' => $now,
                ];
            }
        }
        foreach (array_chunk($questions, 100) as $rows) {
            DB::table('learning_course_questions')->insert($rows);
        }
        foreach (array_chunk($links, 100) as $rows) {
            DB::table('learning_course_resources')->insert($rows);
        }
    }
}
