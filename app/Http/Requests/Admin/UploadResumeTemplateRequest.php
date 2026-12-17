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
        $rules = ['template' => ['required', 'file', 'extensions:docx', 'mimetypes:application/vnd.openxmlformats-officedocument.wordprocessingml.document,application/zip', 'max:5120']];
        if ($this->routeIs('admin.resume-templates.analyze')) return $rules;
        return [...$rules,
            'name'=>['required','string','max:75'], 'category'=>['required','string','max:60'],
            'description'=>['required','string','max:180'], 'rights_confirmed'=>['accepted'],
        ];
    }
}
