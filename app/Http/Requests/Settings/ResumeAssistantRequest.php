<?php

namespace App\Http\Requests\Settings;

use Illuminate\Foundation\Http\FormRequest;

final class ResumeAssistantRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user() !== null;
    }

    public function withValidator($validator): void
    {
        $validator->after(function ($validator): void {
            if ($this->has('document') && strlen(json_encode($this->input('document'), JSON_INVALID_UTF8_SUBSTITUTE) ?: '') > 150000) {
                $validator->errors()->add('document', 'The résumé is too long. Shorten the descriptions before saving.');
            }
            // Validate only populated, visible entries in groups being marked complete.
            // Draft saves can still contain incomplete optional entries in other groups.
            if ($validator->errors()->isNotEmpty() || $this->routeIs('member.resume-assistant.export')) return;
            $groups = [
                'experience' => ['experience', 'projects', 'leadership'],
                'education' => ['education', 'certifications', 'achievements'],
                'skills' => ['skills', 'languages', 'research', 'publications', 'competitions'],
                'additional' => ['interests', 'references', 'additional'],
            ];
            $template = \App\Domain\Identity\Services\ResumeBuilderTemplates::get($this->input('template_id'));
            $visible = \App\Domain\Identity\Services\ResumeBuilderTemplates::project($this->input('document', []), $template);
            foreach ($this->input('completed_groups', []) as $group) {
                foreach ($groups[$group] ?? [] as $section) {
                    foreach ($visible[$section] ?? [] as $index => $entry) {
                        if (!array_filter($entry, fn ($value) => trim((string) $value) !== '')) continue;
                        foreach (in_array($section, ['education', 'experience'], true) ? ['title', 'subtitle'] : ['title'] as $field) {
                            if (trim((string) ($entry[$field] ?? '')) === '') {
                                $validator->errors()->add("document.$section.$index.$field", 'Complete this entry or remove the empty details before continuing.');
                            }
                        }
                    }
                }
            }
        });
    }

    public function rules(): array
    {
        if ($this->routeIs('member.resume-assistant.export')) {
            $rules = \App\Domain\Identity\Services\ResumeDocument::rules();
            $rules['document'][0] = 'required';
            return [
                ...$rules,
                ...\App\Domain\Identity\Services\ResumeLayout::rules(),
                'format' => ['required', 'in:pdf,word'],
                'template_id' => ['sometimes', 'string', \Illuminate\Validation\Rule::in(\App\Domain\Identity\Services\ResumeBuilderTemplates::ids())],
                'name' => ['nullable', 'string', 'max:255'],
                'email' => ['nullable', 'string', 'max:255'],
                'role' => ['nullable', 'string', 'max:80'],
                'location' => ['nullable', 'string', 'max:241'],
                'summary' => ['nullable', 'string', 'max:2000'],
            ];
        }
        return [
            ...\App\Domain\Identity\Services\ResumeDocument::rules(),
            'action' => ['required', 'in:draft,submit'],
            'template_id' => ['sometimes', 'string', \Illuminate\Validation\Rule::in(\App\Domain\Identity\Services\ResumeBuilderTemplates::ids())],
            'completed_groups' => ['sometimes', 'array', 'list', 'max:5'],
            'completed_groups.*' => ['required', 'distinct', 'in:personal,experience,education,skills,additional'],
            'sync_profile' => ['sometimes', 'boolean'],
            'version' => ['required', 'string', 'size:64'],
            'name' => [\Illuminate\Validation\Rule::requiredIf(fn () => $this->input('action') === 'submit' || in_array('personal', (array) $this->input('completed_groups', []), true)), 'nullable', 'string', 'max:255'],
            'email' => [\Illuminate\Validation\Rule::requiredIf(fn () => $this->input('action') === 'submit' || in_array('personal', (array) $this->input('completed_groups', []), true)), 'nullable', 'email', 'max:255'],
            'role' => ['nullable', 'string', 'max:80'],
            'company' => ['nullable', 'string', 'max:150'],
            'location' => ['nullable', 'string', 'max:241'],
            'summary' => ['nullable', 'string', 'max:2000'],
            'period' => ['nullable', 'string', 'max:110'],
            'responsibilities' => ['nullable', 'string', 'max:4000'],
            'skills' => ['nullable', 'string', 'max:5000'],
            'degree' => ['nullable', 'string', 'max:180'],
            'institution' => ['nullable', 'string', 'max:180'],
            'certification' => ['nullable', 'string', 'max:100'],
        ];
    }
}
