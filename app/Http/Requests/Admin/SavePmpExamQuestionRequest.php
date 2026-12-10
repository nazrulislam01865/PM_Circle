<?php

namespace App\Http\Requests\Admin;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;
use Illuminate\Support\Facades\DB;
use App\Support\Admin\PmpClassificationMasterData;
use App\Support\Admin\PmpQuestionTypes;

final class SavePmpExamQuestionRequest extends FormRequest
{
    public function authorize(): bool
    {
        return (bool) $this->user()?->is_admin;
    }

    protected function prepareForValidation(): void
    {
        // Legacy clients omitted this field. Preserve the existing single-select contract.
        if (! $this->has('question_type')) {
            $this->merge(['question_type' => PmpQuestionTypes::DEFAULT]);
        }
        // Keep the legacy create API compatible, while validating the effective review state.
        if (! $this->routeIs('admin.pmp-questions.update') && ! $this->has('review_status')) {
            $this->merge(['review_status' => $this->boolean('is_active') ? 'Approved' : 'Editorial draft']);
        }
    }

    public function rules(): array
    {
        $record = $this->routeIs('admin.pmp-questions.update')
            ? DB::table('pmp_exam_questions')->where('id', $this->route('question'))->first(['question_type', 'domain', 'difficulty', 'approach', 'review_status'])
            : null;
        $values = PmpClassificationMasterData::values(PmpClassificationMasterData::options((array) $record));
        $historical = $record?->question_type;
        return [
            'domain' => ['required', Rule::in($values['domain'])],
            'difficulty' => ['required', Rule::in($values['difficulty'])],
            'prompt' => ['required', 'string', 'max:10000'],
            'options' => ['required', 'array', 'size:4'],
            'options.A' => ['required', 'string', 'max:10000'],
            'options.B' => ['required', 'string', 'max:10000'],
            'options.C' => ['required', 'string', 'max:10000'],
            'options.D' => ['required', 'string', 'max:10000'],
            'correct_option' => ['required', Rule::in(['A', 'B', 'C', 'D'])],
            'correct_answer_text' => ['nullable', 'string', 'max:10000'],
            'explanation' => ['nullable', 'string', 'max:10000'],
            'other_options' => [Rule::excludeIf(function (): bool {
                $rationales = $this->input('option_rationales');
                if (! is_array($rationales)) return false;
                foreach (['A', 'B', 'C', 'D'] as $option) {
                    if ($option !== $this->input('correct_option') && is_string($rationales[$option] ?? null) && trim($rationales[$option]) !== '') return true;
                }
                return false;
            }), 'nullable', 'string', 'max:10000'],
            'takeaway' => ['nullable', 'string', 'max:10000'],
            'concepts' => ['nullable', 'string', 'max:10000'],
            'references' => ['nullable', 'string', 'max:10000'],
            'eco_task_id' => ['nullable', 'string', 'max:24'],
            'eco_task_focus' => ['nullable', 'string', 'max:255'],
            'approach' => ['nullable', Rule::in($values['approach'])],
            'option_rationales' => ['nullable', 'array'],
            'option_rationales.*' => ['nullable', 'string', 'max:10000'],
            'pmbok_performance_domain' => ['nullable', 'string', 'max:150'],
            'legacy_knowledge_area' => ['nullable', 'string', 'max:150'],
            'industry' => ['nullable', 'string', 'max:120'],
            'question_type' => ['required', Rule::in(PmpQuestionTypes::values($historical))],
            'reference_publication' => ['nullable', 'string', 'max:255'],
            'reference_section' => ['nullable', 'string', 'max:100'],
            'reference_heading' => ['nullable', 'string', 'max:255'],
            'reference_pdf_page' => ['nullable', 'integer', 'between:1,32767'],
            'eco_reference' => ['nullable', 'string', 'max:350'],
            'review_status' => ['sometimes', Rule::in($values['review_status'])],
            'is_active' => ['required', 'boolean'],
        ];
    }
}
