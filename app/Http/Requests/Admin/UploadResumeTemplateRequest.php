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
        if ($this->routeIs('admin.resume-templates.analyze')) {
            return ['template' => ['required', 'file', 'extensions:json,docx', 'max:5120']];
        }

        // Keep the original JSON upload API and allow a reviewed definition.
        return [
            'template' => ['required_without:definition', 'prohibits:definition', 'file', 'extensions:json', 'max:32'],
            'definition' => ['required_without:template', 'prohibits:template', 'string', 'max:32768'],
        ];
    }
}
