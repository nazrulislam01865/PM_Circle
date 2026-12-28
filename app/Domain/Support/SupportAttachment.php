<?php

namespace App\Domain\Support;

use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;

/** The one file a support or feedback message may carry. */
final class SupportAttachment
{
    private const GUEST_FOLDER = 'support/guest';

    /** @return list<string> */
    public static function rules(mixed $file = null): array
    {
        $rules = ['nullable', 'file', 'mimes:jpg,jpeg,png,webp,pdf', 'max:5120'];
        if ($file instanceof UploadedFile && str_starts_with((string) $file->getMimeType(), 'image/')) {
            $rules[] = 'dimensions:max_width=6000,max_height=6000';
        }

        return $rules;
    }

    /** A guest's file is named after the message receipt, so the admin inbox can find it. */
    public static function storeForGuest(UploadedFile $file, string $receipt): bool
    {
        self::forgetUnconfirmed();

        return (bool) $file->storeAs(self::GUEST_FOLDER, $receipt.'.'.$file->extension(), 'local');
    }

    public static function guestPath(string $receipt): ?string
    {
        foreach (Storage::disk('local')->files(self::GUEST_FOLDER) as $path) {
            if (pathinfo($path, PATHINFO_FILENAME) === $receipt) {
                return $path;
            }
        }

        return null;
    }

    /** Files of messages that were never confirmed by e-mail are removed after a day. */
    private static function forgetUnconfirmed(): void
    {
        $disk = Storage::disk('local');
        foreach ($disk->files(self::GUEST_FOLDER) as $path) {
            if ($disk->lastModified($path) < now()->subDay()->getTimestamp()
                && ! DB::table('verified_guest_support_messages')->where('receipt', pathinfo($path, PATHINFO_FILENAME))->exists()) {
                $disk->delete($path);
            }
        }
    }
}
