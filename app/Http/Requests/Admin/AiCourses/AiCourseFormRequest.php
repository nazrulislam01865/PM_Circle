<?php

namespace App\Http\Requests\Admin\AiCourses;

use Illuminate\Contracts\Validation\Validator;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\ValidationException;

/** Shared base: route permissions are enforced by EnsureAdminPermission; failures use the prototype's single messages. */
abstract class AiCourseFormRequest extends FormRequest
{
    public function authorize(): bool
    {
        return (bool) $this->user()?->is_admin;
    }

    /** @return array{0: string, 1: string} error key and message for a failed field */
    abstract protected function message(string $field): array;

    protected function failedValidation(Validator $validator): void
    {
        $messages = [];
        foreach ($validator->errors()->keys() as $field) {
            [$key, $message] = $this->message($field);
            $messages[$key] ??= $message;
        }
        throw ValidationException::withMessages($messages)->redirectTo($this->getRedirectUrl());
    }
}
