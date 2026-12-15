<?php

namespace App\Http\Requests\Admin;

use App\Support\Admin\StaffAccess;
use Illuminate\Foundation\Http\FormRequest;

final class UploadResumeTemplateRequest extends FormRequest
{
    public function authorize(): bool
    {
        return StaffAccess::allows($this->user(), 'resume_templates.view')
            && StaffAccess::allows($this->user(), 'resume_templates.upload')
            && StaffAccess::allows($this->user(), 'resume_templates.publish');
    }

    public function rules(): array
    {
        return ['template' => ['required', 'file', 'extensions:json', 'max:32']];
    }
}
