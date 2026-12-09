<?php

namespace App\Http\Requests\Admin;

use Illuminate\Foundation\Http\FormRequest;

final class UpdateSiteBrandingRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user()?->is_admin === true;
    }

    public function rules(): array
    {
        return [
            'revision' => ['required', 'integer', 'min:0'],
            // Accept older clients, but uploads are always rendered as complete artwork.
            'logo_mode' => ['sometimes', 'in:symbol,wordmark'],
            'logo' => ['nullable', \Illuminate\Validation\Rule::prohibitedIf($this->boolean('reset_logo')), 'image', 'mimes:png,jpg,jpeg,webp', 'max:2048', 'dimensions:min_width=32,min_height=32,max_width=2048,max_height=2048'],
            'footer_logo' => ['nullable', \Illuminate\Validation\Rule::prohibitedIf($this->boolean('reset_footer_logo')), 'image', 'mimes:png,jpg,jpeg,webp', 'max:2048', 'dimensions:min_width=32,min_height=32,max_width=2048,max_height=2048'],
            'favicon' => ['nullable', \Illuminate\Validation\Rule::prohibitedIf($this->boolean('reset_favicon')), 'image', 'mimes:png', 'max:512', 'dimensions:min_width=32,min_height=32,max_width=512,max_height=512,ratio=1/1'],
            'reset_logo' => ['sometimes', 'boolean'],
            'reset_footer_logo' => ['sometimes', 'boolean'],
            'reset_favicon' => ['sometimes', 'boolean'],
        ];
    }
}
