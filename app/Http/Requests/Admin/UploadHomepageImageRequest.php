<?php

namespace App\Http\Requests\Admin;

use App\Support\Admin\AiPublicImage;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;
use Illuminate\Validation\Validator;

final class UploadHomepageImageRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user()?->is_admin === true;
    }

    public function after(): array
    {
        return [function (Validator $validator): void {
            if ($validator->errors()->isNotEmpty() || ! $this->filled('image_slot')) return;
            $format = AiPublicImage::formats()[$this->input('image_slot')];
            if (! AiPublicImage::matches(@getimagesize($this->file('image')->getPathname()), $format)) {
                $validator->errors()->add('image', AiPublicImage::message($format));
            }
        }];
    }

    public function rules(): array
    {
        return ['image' => ['required', 'image', 'mimes:png,jpg,jpeg,webp', 'max:2048'], 'image_slot' => ['sometimes', 'required', 'string', Rule::in(array_keys(AiPublicImage::formats()))]];
    }
}
