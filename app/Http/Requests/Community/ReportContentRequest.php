<?php

namespace App\Http\Requests\Community;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

final class ReportContentRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user() !== null;
    }

    public function rules(): array
    {
        return [
            'reason' => ['required', Rule::in(['spam', 'harassment', 'hate', 'privacy', 'other'])],
            'details' => ['required_if:reason,other', 'nullable', 'string', 'max:1000'],
        ];
    }
}
