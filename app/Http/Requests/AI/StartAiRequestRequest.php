<?php

namespace App\Http\Requests\AI;

use App\Domain\AI\Services\AiFeatureCatalog;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

final class StartAiRequestRequest extends FormRequest
{
    public function authorize(): bool { return $this->user() !== null; }

    public function rules(): array
    {
        return [
            'client_request_key' => ['required', 'uuid', 'max:120'],
            'feature' => ['required', 'string', Rule::in(array_diff(array_keys(AiFeatureCatalog::FEATURES),
                ['scenario_generate', 'trend_draft', 'daily_challenge_review']))],
            'subject' => ['sometimes', 'array:attempt_id,question_id,response_id,resume_id,section,draft,resume_facts,resume_context,answer_id,answer_revision,course_slug,lesson_key,language,reading_section,focus,selection_start,selection_length'],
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
            'conversation_id' => ['sometimes', 'integer', 'min:1'],
            'message' => ['nullable', 'string', 'max:20000'],
            'consent' => ['sometimes', 'boolean'],
            'accepted_credit_rate' => ['sometimes', 'integer', 'min:0', 'max:100000', 'prohibited_unless:feature,resume_rewrite'],
            'accepted_max_credits' => ['required', 'integer', 'min:0', 'max:100000'],
        ];
    }
}
