<?php

namespace App\Rules;

use Closure;
use Illuminate\Contracts\Validation\ValidationRule;
use Illuminate\Http\UploadedFile;

final class SafeMemberUploadName implements ValidationRule
{
    public function validate(string $attribute, mixed $value, Closure $fail): void
    {
        if (! $value instanceof UploadedFile || ! $value->isValid()) {
            return; // Ordinary file/MIME/size validation handles invalid uploads.
        }
        $original = $value->getClientOriginalPath();
        if ($original !== $value->getClientOriginalName() || str_contains($original, '/')
            || str_contains($original, '\\') || preg_match('/[[:cntrl:]]/', $original)) {
            $fail('Choose a file with a plain filename, without a directory path.');
            return;
        }

        $extensions = match ($value->getMimeType()) {
            'image/png' => ['png'], 'image/jpeg' => ['jpg', 'jpeg'], 'image/webp' => ['webp'],
            'image/gif' => ['gif'], 'application/pdf' => ['pdf'],
            'application/vnd.openxmlformats-officedocument.wordprocessingml.document' => ['docx'],
            default => null,
        };
        if ($extensions !== null && ! in_array(strtolower($value->getClientOriginalExtension()), $extensions, true)) {
            $fail('The file extension does not match the contents.');
        }
    }
}
