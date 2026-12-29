<?php

namespace App\Support\Admin;

use enshrined\svgSanitize\Sanitizer;
use Illuminate\Http\UploadedFile;

/** Detects and hardens uploaded SVG branding assets before they are stored or served. */
final class SvgAsset
{
    public static function isSvg(?UploadedFile $file): bool
    {
        if (! $file instanceof UploadedFile || ! $file->isValid()) {
            return false;
        }

        if (str_contains(strtolower((string) $file->getMimeType()), 'svg')) {
            return true;
        }

        if (strtolower((string) $file->getClientOriginalExtension()) !== 'svg') {
            return false;
        }

        return self::looksLikeSvg((string) @file_get_contents($file->getRealPath(), false, null, 0, 4096));
    }

    public static function looksLikeSvg(string $head): bool
    {
        return stripos($head, '<svg') !== false;
    }

    /** Returns sanitized SVG markup, or null when the file cannot be made safe. */
    public static function sanitize(string $raw): ?string
    {
        if (! self::looksLikeSvg($raw)) {
            return null;
        }

        $sanitizer = new Sanitizer;
        $sanitizer->removeRemoteReferences(true);
        $clean = $sanitizer->sanitize($raw);

        if (! is_string($clean) || ! self::looksLikeSvg($clean)) {
            return null;
        }

        return $clean;
    }
}
