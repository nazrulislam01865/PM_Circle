<?php

namespace App\Http\Requests\Admin;

use App\Support\Admin\SvgAsset;
use Closure;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Http\UploadedFile;
use Illuminate\Validation\Rule;

final class UpdateSiteBrandingRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user()?->is_admin === true;
    }

    /**
     * @return array<string, mixed>
     */
    public function rules(): array
    {
        $artworkRules = fn (string $field): array => ['nullable', Rule::prohibitedIf($this->boolean('reset_'.$field)), 'image', 'mimes:png,jpg,jpeg,webp', 'max:2048', 'dimensions:min_width=32,min_height=32,max_width=4096,max_height=4096'];

        // Logos accept scalable SVG (sanitized on store) or a raster image up to 4096 px per side.
        $logoRules = fn (string $field): array => SvgAsset::isSvg($this->file($field))
            ? $this->svgRules($field, 2048)
            : ['nullable', Rule::prohibitedIf($this->boolean('reset_'.$field)), 'image', 'mimes:png,jpg,jpeg,webp', 'max:2048', 'dimensions:min_width=32,min_height=32,max_width=4096,max_height=4096'];

        return [
            'login_artwork' => $artworkRules('login_artwork'),
            'signup_artwork' => $artworkRules('signup_artwork'),
            'reset_login_artwork' => ['sometimes', 'boolean'],
            'reset_signup_artwork' => ['sometimes', 'boolean'],
            'revision' => ['required', 'integer', 'min:0'],
            // Accept older clients, but uploads are always rendered as complete artwork.
            'logo_mode' => ['sometimes', 'in:symbol,wordmark'],
            'logo' => $logoRules('logo'),
            'footer_logo' => $logoRules('footer_logo'),
            'favicon' => SvgAsset::isSvg($this->file('favicon'))
                ? $this->svgRules('favicon', 512)
                : ['nullable', Rule::prohibitedIf($this->boolean('reset_favicon')), 'image', 'mimes:png', 'max:512', 'dimensions:min_width=32,min_height=32,max_width=1024,max_height=1024,ratio=1/1'],
            'reset_logo' => ['sometimes', 'boolean'],
            'reset_footer_logo' => ['sometimes', 'boolean'],
            'reset_favicon' => ['sometimes', 'boolean'],
        ];
    }

    /**
     * Rules for an SVG upload: dimensions cannot be measured, so verify the markup instead.
     *
     * @return list<mixed>
     */
    private function svgRules(string $field, int $maxKb): array
    {
        return ['nullable', Rule::prohibitedIf($this->boolean('reset_'.$field)), 'file', 'max:'.$maxKb, $this->svgContentRule()];
    }

    private function svgContentRule(): Closure
    {
        return function (string $attribute, mixed $value, Closure $fail): void {
            if (! $value instanceof UploadedFile
                || ! SvgAsset::looksLikeSvg((string) @file_get_contents($value->getRealPath(), false, null, 0, 4096))
                || SvgAsset::sanitize((string) @file_get_contents($value->getRealPath())) === null) {
                $fail('The '.str_replace('_', ' ', $attribute).' must be a valid SVG image.');
            }
        };
    }
}
