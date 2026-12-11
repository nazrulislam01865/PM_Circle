<?php

namespace App\Http\Requests\PublicSite;

use Illuminate\Foundation\Http\FormRequest;

final class LaunchSubscriptionRequest extends FormRequest
{
    protected function getRedirectUrl(): string
    {
        return route('launch.index').'#notify';
    }

    public function authorize(): bool
    {
        return true;
    }

    protected function prepareForValidation(): void
    {
        $email = $this->input('email');

        if (is_string($email)) {
            $this->merge(['email' => mb_strtolower(trim($email))]);
        }
    }

    public function rules(): array
    {
        return [
            'name' => ['required', 'string', 'max:120'],
            'profession' => ['required', 'string', 'max:120'],
            'email' => ['required', 'string', 'email:rfc', 'max:254'],
            'website' => ['nullable', 'string', 'size:0'],
        ];
    }

    public function attributes(): array
    {
        return ['name' => 'full name', 'website' => 'verification field'];
    }
}
