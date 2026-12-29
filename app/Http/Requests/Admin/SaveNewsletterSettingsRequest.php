<?php

namespace App\Http\Requests\Admin;

use App\Domain\Newsletter\Services\NewsletterSettings;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Validator;

final class SaveNewsletterSettingsRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user() !== null;
    }

    public function rules(): array
    {
        $rules = ['version' => ['required', 'integer', 'min:1'], 'settings' => ['required', 'array:'.implode(',', array_keys(NewsletterSettings::defaults()))]];
        foreach (NewsletterSettings::rules() as $key => $rule) {
            $rules['settings.'.$key] = $rule;
        }

        return $rules;
    }

    public function after(): array
    {
        return [function (Validator $validator): void {
            if ($validator->errors()->isNotEmpty()) {
                return;
            }
            foreach (NewsletterSettings::problems($this->input('settings')) as $key => $message) {
                $validator->errors()->add('settings.'.$key, $message);
            }
        }];
    }

    /** Typed values in a stable order, so an unchanged save is recognised as unchanged. */
    public function settings(): array
    {
        $data = $this->validated('settings');
        foreach (NewsletterSettings::defaults() as $key => $default) {
            if (is_bool($default)) {
                $data[$key] = (bool) $data[$key];
            } elseif (is_int($default) && $key !== 'monthly_cap') {
                $data[$key] = (int) $data[$key];
            }
        }
        $data['monthly_cap'] = round((float) $data['monthly_cap'], 2);
        foreach (['topics', 'audiences', 'regions', 'exclusions'] as $key) {
            $data[$key] = array_map(static fn ($item) => ['name' => trim($item['name']), 'active' => (bool) $item['active']], array_values($data[$key]));
        }
        $data['weekdays'] = array_map('intval', $data['weekdays']);
        sort($data['weekdays']);
        sort($data['dates']);
        sort($data['times']);
        $data['image_rules'] ??= null;
        $data['image_instructions'] = trim((string) ($data['image_instructions'] ?? ''));

        return $data;
    }
}
