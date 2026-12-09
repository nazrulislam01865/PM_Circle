<?php

namespace App\Http\Requests\Admin;

use App\Support\Admin\HomepageMasterData;
use App\Support\Admin\EditorialImageRatio;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

final class StoreMasterDataOptionRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user()?->is_admin === true;
    }

    protected function prepareForValidation(): void
    {
        if ($this->input('category') === HomepageMasterData::EDITORIAL_IMAGE_RATIO && is_string($this->input('value'))) {
            $ratio = EditorialImageRatio::normalize(trim($this->input('value')));
            if ($ratio !== null) {
                $this->merge(['value' => $ratio]);
            }
        }
    }

    public function rules(): array
    {
        return [
            'category' => ['required', Rule::in(array_keys($this->routeIs('admin.navigation.store') ? HomepageMasterData::NAVIGATION_GROUPS : HomepageMasterData::editableDropdownGroups()))],
            'value' => ['required', 'string', 'max:160', Rule::unique('master_data_options')->where('category', $this->input('category')),
                function (string $attribute, mixed $value, \Closure $fail): void {
                    if ($this->input('category') === HomepageMasterData::EDITORIAL_IMAGE_RATIO && is_string($value)) {
                        if (! HomepageMasterData::isAllowedNewValue(HomepageMasterData::EDITORIAL_IMAGE_RATIO, $value)) {
                            $fail('Enter an aspect ratio such as 16:9 or 3:2, not pixel dimensions.');
                        }
                        return;
                    }
                    if (! is_string($value) || ! HomepageMasterData::isAllowedNewValue((string) $this->input('category'), $value)) {
                        $fail('Choose a supported value for this category. Links must stay on this website; new icon types require a code update.');
                    }
                }],
            'label' => ['required', 'string', 'max:160'],
        ];
    }
}
