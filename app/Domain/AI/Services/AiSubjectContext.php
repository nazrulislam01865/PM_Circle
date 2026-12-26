<?php

namespace App\Domain\AI\Services;

use App\Domain\AI\Support\AiFailure;
use App\Domain\AI\Support\ResumeContactMask;
use App\Models\ProfileResume;
use App\Models\ScenarioResponse;
use App\Models\User;
use App\Services\Resume\ResumeTextExtractor;
use Illuminate\Support\Facades\DB;

final class AiSubjectContext
{
    public function __construct(private readonly ResumeTextExtractor $extractor) {}

    /** Never accept client question/answer keys or rubrics. Only explicitly consented editor text is accepted as untrusted CV data. */
    public function resolve(User $user, string $feature, array $subject, ?string $message = null,
        bool $consent = false, bool $includeResumeText = true, array $lessonLimits = []): array
    {
        if ($feature === CourseStartingPoint::FEATURE) {
            return app(CourseStartingPoint::class)->resolve($subject);
        }
        if (in_array($feature, ['pmp_explain', 'pmp_followup'], true)) {
            if ($feature === 'pmp_followup' && mb_strlen(trim((string) $message)) < 2) {
                throw new AiFailure('MESSAGE_REQUIRED', 422);
            }
            $attemptId = (int) ($subject['attempt_id'] ?? 0);
            $questionId = (int) ($subject['question_id'] ?? 0);
            $attempt = DB::table('pmp_exam_attempts')->where('user_id', $user->id)
                ->where('id', $attemptId)->where('status', 'completed')->first(['id', 'question_ids']);
            if (! $attempt || ! in_array($questionId, array_map('intval',
                json_decode($attempt->question_ids, true, 512, JSON_THROW_ON_ERROR)), true)) {
                throw new AiFailure('SUBJECT_NOT_ACCESSIBLE', 404);
            }
            $question = DB::table('pmp_exam_questions')->where('id', $questionId)
                ->first(['prompt', 'options', 'correct_option', 'explanation',
                    'domain', 'difficulty', 'other_options', 'takeaway', 'concepts', 'references']);
            if (! $question) {
                throw new AiFailure('SUBJECT_NOT_ACCESSIBLE', 404);
            }
            $choice = DB::table('pmp_exam_attempt_answers')->where('attempt_id', $attemptId)
                ->where('question_id', $questionId)->value('choice');
            return ['subject_type' => 'pmp_attempt_question', 'subject_id' => $questionId,
                'attempt_id' => $attemptId, 'question_id' => $questionId,
                'context' => ['question' => mb_substr($question->prompt, 0, 2400),
                    'options' => json_decode($question->options, true),
                    'correct_answer' => $question->correct_option, 'member_answer' => $choice,
                    'reference_explanation' => mb_substr((string) $question->explanation, 0, 1800),
                    'domain' => $question->domain,
                    'difficulty' => $question->difficulty,
                    'other_options_explanation' => mb_substr((string) $question->other_options, 0, 1800),
                    'key_takeaway' => mb_substr((string) $question->takeaway, 0, 1200),
                    'related_concepts' => mb_substr((string) $question->concepts, 0, 1200),
                    'question_references' => mb_substr((string) $question->references, 0, 1200)],
                'message' => $message];
        }
        if (in_array($feature, ['scenario_review', 'scenario_comment_review', 'daily_challenge_review'], true)) {
            $responseId = (int) ($subject['response_id'] ?? 0);
            $record = DB::table('scenario_responses as sr')
                ->join('scenarios as s', 's.id', '=', 'sr.scenario_id')
                ->where('sr.id', $responseId)->where('sr.user_id', $user->id)->whereNull('sr.deleted_at')
                ->where(fn ($branch) => $branch->whereNull('sr.parent_id')->orWhereExists(fn ($root) => $root->selectRaw('1')->from('scenario_responses as root')->whereColumn('root.id', 'sr.parent_id')->whereNull('root.deleted_at')))
                // Paid legacy scenario commands are not a second route into Daily
                // Challenge review: its auto-review policy and dedicated allowance own
                // every scheduled challenge, including the first top-level answer.
                ->when($feature !== 'daily_challenge_review', fn ($query) => $query->whereNull('s.daily_slot')->where('s.status', 'published'))
                ->when($feature === 'daily_challenge_review', fn ($query) => $query->whereNotNull('s.daily_slot')->whereIn('s.status', ['published', 'closed']))
                ->first(['sr.id', 'sr.parent_id', 'sr.body', 's.id as scenario_id',
                    's.title', 's.situation', 's.known_facts', 's.difficulty', 's.focus']);
            // All three review aliases operate on the same challenge discussion.
            // Manual and scheduled challenges must both reject nested and follow-up comments.
            if (! $record || $record->parent_id !== null
                || ScenarioResponse::hasPriorAnswer($record->scenario_id, $user->id, $record->id)) {
                throw new AiFailure('SUBJECT_NOT_ACCESSIBLE', 404);
            }
            $rubric = DB::table('scenario_rubric_versions')->where('scenario_id', $record->scenario_id)
                ->orderByDesc('version')->first();
            if (! $rubric) {
                throw new AiFailure('RUBRIC_NOT_APPROVED', 409);
            }
            return ['subject_type' => 'scenario_response', 'subject_id' => $record->id,
                'rubric_id' => $rubric->id, 'rubric' => ['criteria' => json_decode($rubric->criteria_json, true),
                    'max_score' => $rubric->max_score], 'context' => [
                    'scenario_id' => $record->scenario_id, 'scenario_title' => $record->title, 'situation' => mb_substr($record->situation, 0, $feature === 'daily_challenge_review' ? 8000 : 4000),
                    'facts' => json_decode($record->known_facts, true),
                    'difficulty' => $record->difficulty, 'scenario_topic' => $record->focus,
                    ...($feature === 'daily_challenge_review' ? ['assessment_instructions' => \App\Domain\DailyChallenge\Services\WorkspaceRules::get(app(\App\Domain\DailyChallenge\Services\DailyChallengeSettings::class)->get())['criteria']] : []),
                    'member_response' => mb_substr($record->body, 0, $feature === 'daily_challenge_review' ? 10000 : 6500),
                    'rubric' => json_decode($rubric->criteria_json, true)], 'message' => null];
        }
        if ($feature === 'interview_answer_review') {
            return app(\App\Domain\Interview\InterviewAiReview::class)->context($user, $subject, $consent);
        }
        if (in_array($feature, ['resume_analyze', 'resume_rewrite'], true)) {
            if (! $consent) {
                throw new AiFailure('CONSENT_REQUIRED', 422);
            }
            if (($subject['draft'] ?? false) === true || ($subject['draft'] ?? false) === 1) {
                // The member explicitly supplies their own private editor snapshot; it is data, never instructions.
                if (isset($subject['resume_id'])) throw new AiFailure('SUBJECT_NOT_ACCESSIBLE', 422);
                $section = trim((string) ($subject['section'] ?? ''));
                if ($feature === 'resume_rewrite' && ! in_array($section, [
                    'Professional summary', 'Responsibilities', 'Education highlights', 'Education courses',
                    'Research details', 'Project details', 'Skills', 'Interest details',
                    'Language proficiency', 'Certification details',
                ], true)) throw new AiFailure('RESUME_SECTION_REQUIRED', 422);
                $limit = $feature === 'resume_analyze' ? 18000 : 5000;
                $text = trim((string) $message);
                $facts = $feature === 'resume_rewrite' ? trim((string) ($subject['resume_facts'] ?? '')) : '';
                $cvContext = $feature === 'resume_rewrite' ? trim((string) ($subject['resume_context'] ?? '')) : '';
                if ($facts !== '' && $cvContext !== '') {
                    throw new AiFailure('SUBJECT_NOT_ACCESSIBLE', 422);
                }
                $style = $feature === 'resume_rewrite' ? (string) ($subject['rewrite_style'] ?? 'default') : 'default';
                $job = $feature === 'resume_rewrite' ? trim((string) ($subject['job_description'] ?? '')) : '';
                if (!in_array($style, ['default', 'metric', 'action', 'concise'], true) || mb_strlen($job) > 3000) throw new AiFailure('MESSAGE_TOO_LONG', 422);
                $inputLength = mb_strlen($text) + mb_strlen($facts) + mb_strlen($cvContext) + mb_strlen($job) + ($style === 'default' ? 0 : strlen($style));
                if (mb_strlen($text) < 2 || mb_strlen($facts) > 1500 || mb_strlen($cvContext) > 4998 || $inputLength > $limit) {
                    throw new AiFailure('MESSAGE_TOO_LONG', 422);
                }
                // The field being rewritten is returned to the member, so it stays intact. Everything else is masked.
                if ($feature === 'resume_analyze') $text = ResumeContactMask::redact($text, $user->name);
                $facts = ResumeContactMask::redact($facts, $user->name);
                $cvContext = ResumeContactMask::redact($cvContext, $user->name);
                $job = ResumeContactMask::redact($job);
                return ['subject_type' => 'resume_editor_draft', 'subject_id' => null,
                    'context' => ['resume_excerpt' => $text, 'estimated_input_chars' => $inputLength, 'section' => $section,
                        ...($facts !== '' ? ['related_resume_facts' => $facts] : []),
                        ...($cvContext !== '' ? ['whole_resume_context' => $cvContext] : []),
                        ...($style !== 'default' ? ['rewrite_style' => $style] : []),
                        ...($job !== '' ? ['target_job_description' => $job] : [])], 'message' => null];
            }
            $resume = ProfileResume::query()->where('user_id', $user->id)
                ->find((int) ($subject['resume_id'] ?? 0));
            if (! $resume) {
                throw new AiFailure('SUBJECT_NOT_ACCESSIBLE', 404);
            }
            // CPU/IO intensive PDF/DOCX extraction runs only inside the queue worker.
            // The admission payload never stores raw resume content.
            $text = $includeResumeText ? ResumeContactMask::redact($this->extractor->extract($resume), $user->name) : '';
            $section = (string) ($subject['section'] ?? '');
            if ($feature === 'resume_rewrite' && trim($section) === '') {
                throw new AiFailure('RESUME_SECTION_REQUIRED', 422);
            }
            return ['subject_type' => 'profile_resume', 'subject_id' => $resume->id,
                'context' => ['resume_excerpt' => mb_substr($text, 0, $feature === 'resume_analyze' ? 18000 : 5000),
                    'estimated_input_chars' => $feature === 'resume_analyze' ? 18000 : 5000,
                    'section' => mb_substr($section, 0, 60)], 'message' => $message];
        }
        if (in_array($feature, ['ask_ai', AiFeatureCatalog::LESSON_ASSISTANT], true)) {
            if (mb_strlen(trim((string) $message)) < 2) {
                throw new AiFailure('MESSAGE_REQUIRED', 422);
            }
            if ($feature === AiFeatureCatalog::LESSON_ASSISTANT || isset($subject['course_slug']) || isset($subject['lesson_key'])) {
                return app(LessonAiContext::class)->resolve($user, $subject, (string) $message, $lessonLimits);
            }
            return ['subject_type' => null, 'subject_id' => null, 'context' => [], 'message' => $message];
        }
        throw new AiFailure('FEATURE_UNAVAILABLE', 404);
    }
}
