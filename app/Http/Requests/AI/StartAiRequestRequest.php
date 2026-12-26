<?php

namespace App\Http\Requests\AI;

use App\Domain\AI\Services\AiFeatureCatalog;
use App\Domain\AI\Services\CourseStartingPoint;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

final class StartAiRequestRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user() !== null;
    }

    public function rules(): array
    {
        return [
            'client_request_key' => ['required', 'uuid', 'max:120'],
            'feature' => ['required', 'string', Rule::in(array_diff(array_keys(AiFeatureCatalog::FEATURES),
                ['scenario_generate', 'trend_draft', 'daily_challenge_review', 'newsletter_scan', 'newsletter_write', AiFeatureCatalog::TRANSLATION, ...AiFeatureCatalog::COURSE_AUTHORING]))],
            'subject' => ['sometimes', 'array:attempt_id,question_id,response_id,resume_id,section,draft,resume_facts,resume_context,rewrite_style,job_description,answer_id,answer_revision,course_slug,lesson_key,language,reading_section,focus,selection_start,selection_length,starting_point'],
            'subject.starting_point' => ['required_if:feature,'.CourseStartingPoint::FEATURE, 'prohibited_unless:feature,'.CourseStartingPoint::FEATURE, 'array:level,topic,goal,weekly_hours,access'],
            'subject.starting_point.level' => ['required_with:subject.starting_point', 'string', 'max:120'],
            'subject.starting_point.topic' => ['required_with:subject.starting_point', 'string', 'max:120'],
            'subject.starting_point.goal' => ['required_with:subject.starting_point', Rule::in(CourseStartingPoint::GOALS)],
            'subject.starting_point.weekly_hours' => ['required_with:subject.starting_point', 'integer', Rule::in(CourseStartingPoint::WEEKLY_HOURS)],
            'subject.starting_point.access' => ['required_with:subject.starting_point', 'in:all,free,paid'],
            'subject.course_slug' => ['required_if:feature,lesson_ai_assistant', 'required_with:subject.lesson_key,subject.language', 'string', 'max:200'],
            'subject.lesson_key' => ['required_if:feature,lesson_ai_assistant', 'required_with:subject.course_slug', 'string', 'regex:/^[a-f0-9]{64}$/D'],
            'subject.language' => ['sometimes', 'in:en,bn'],
            'subject.reading_section' => ['sometimes', 'integer', 'min:1', 'max:1000'],
            'subject.focus' => ['sometimes', 'in:reading,practice,overview,revision,example,practice_review'],
            'subject.selection_start' => ['required_with:subject.selection_length', 'integer', 'min:0', 'max:200000'],
            'subject.selection_length' => ['required_with:subject.selection_start', 'integer', 'min:1', 'max:2000'],
            'subject.answer_id' => ['required_if:feature,interview_answer_review', 'integer', 'min:1'],
            'subject.answer_revision' => ['required_if:feature,interview_answer_review', 'string', 'regex:/^[a-f0-9]{64}$/D'],
            'subject.attempt_id' => ['sometimes', 'integer', 'min:1'],
            'subject.question_id' => ['sometimes', 'integer', 'min:1'],
            'subject.response_id' => ['sometimes', 'integer', 'min:1'],
            'subject.resume_id' => ['sometimes', 'integer', 'min:1'],
            'subject.draft' => ['sometimes', 'boolean'],
            'subject.section' => ['sometimes', 'string', 'max:60'],
            'subject.resume_facts' => ['sometimes', 'nullable', 'string', 'max:1500', 'prohibits:subject.resume_context', 'prohibited_unless:feature,resume_rewrite', 'prohibited_unless:subject.draft,true,1'],
            'subject.resume_context' => ['sometimes', 'nullable', 'string', 'max:4998', 'prohibits:subject.resume_facts', 'prohibited_unless:feature,resume_rewrite', 'prohibited_unless:subject.draft,true,1'],
            'subject.rewrite_style' => ['sometimes', 'in:default,metric,action,concise', 'prohibited_unless:feature,resume_rewrite', 'prohibited_unless:subject.draft,true,1'],
            'subject.job_description' => ['sometimes', 'nullable', 'string', 'max:3000', 'prohibited_unless:feature,resume_rewrite', 'prohibited_unless:subject.draft,true,1'],
            'conversation_id' => ['sometimes', 'integer', 'min:1'],
            'message' => ['nullable', 'string', 'max:20000'],
            'consent' => ['sometimes', 'boolean'],
            'accepted_credit_rate' => ['sometimes', 'integer', 'min:0', 'max:100000', 'prohibited_unless:feature,resume_rewrite,interview_answer_review'],
            'accepted_max_credits' => ['required_unless:feature,resume_rewrite', 'integer', 'min:0', 'max:100000'],
        ];
    }
}
