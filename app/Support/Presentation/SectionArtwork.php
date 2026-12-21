<?php

namespace App\Support\Presentation;

use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Illuminate\Validation\ValidationException;

final class SectionArtwork
{
    // Uploads use the owning settings endpoint and its normal module permission.
    public const RULES = ['sometimes', 'nullable', 'file', 'image', 'mimetypes:image/jpeg,image/png,image/webp', 'max:2048', 'dimensions:max_width=4096,max_height=4096'];

    public static function store(UploadedFile $file, string $owner): string
    {
        $path = $file->storePublicly("page-sections/{$owner}", 'public');
        if (! $path) {
            throw ValidationException::withMessages(['image' => 'The image could not be stored. Please try again.']);
        }
        return Storage::disk('public')->url($path);
    }
}
