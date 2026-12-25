<?php

namespace App\Http\Requests\Interview;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

final class SubmitAnswerRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user() !== null;
    }

    public function rules(): array
    {
        return [
            'position' => ['required', 'integer', 'min:0', 'max:49'],
            'skip' => ['sometimes', 'boolean'],
            'answer' => ['required_unless:skip,true', 'nullable', 'string', 'max:5000'],
            'mode' => ['required', Rule::in(['type', 'speak'])],
        ];
    }

    public function messages(): array
    {
        return ['answer.max' => 'Shorten your answer to 5,000 characters or fewer.'];
    }
}
