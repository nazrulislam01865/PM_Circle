<?php

namespace App\Support\Admin;

use Illuminate\Support\Facades\Storage;
use Illuminate\Validation\ValidationException;
use League\Flysystem\FilesystemException;

final class AiPublicImage
{
    public static function formats(): array
    {
        return json_decode(file_get_contents(resource_path('js/data/ai-public-image-ratios.json')), true, 512, JSON_THROW_ON_ERROR);
    }

    public static function matches(array|false $dimensions, array $format): bool
    {
        return $dimensions !== false && $dimensions[0] > 0 && $dimensions[1] > 0
            && $dimensions[0] * $format['ratioHeight'] === $dimensions[1] * $format['ratioWidth'];
    }

    public static function message(array $format): string
    {
        return "Image must have an exact {$format['ratioWidth']}:{$format['ratioHeight']} aspect ratio. Recommended: {$format['width']} x {$format['height']} px.";
    }

    /** Check only newly selected images, including direct requests bypassing the uploader. */
    public static function validateSection(string $page, string $section, array $next, array $previous): void
    {
        $slot = match ($page.':'.$section) {
            'explore-ai:banner' => 'explore-hero',
            'explore-ai:features' => 'explore-feature',
            'ai-resume-assistant:experience' => 'resume-experience',
            'ai-resume-assistant:steps' => 'resume-step',
            default => null,
        };
        if ($slot === null) return;
        $list = match ($slot) { 'explore-feature' => 'featureCards', 'resume-step' => 'steps', default => null };
        $before = $list ? array_column($previous[$list] ?? [], 'image') : [$previous['image'] ?? null];
        $rows = $list ? ($next[$list] ?? []) : [$next];
        $format = self::formats()[$slot];
        $checked = [];
        foreach ($rows as $index => $row) {
            $url = $row['image'] ?? null;
            // Legacy images are grandfathered within their existing section, including reordering.
            if (! $url || in_array($url, $before, true) || isset($checked[$url])) continue;
            $dimensions = self::dimensions($url);
            if (! self::matches($dimensions, $format)) {
                $field = $list ? "content.$list.$index.image" : 'content.image';
                throw ValidationException::withMessages([$field => self::message($format)]);
            }
            $checked[$url] = true;
        }
    }

    private static function dimensions(string $url): array|false
    {
        if (preg_match('~^/images/(?:home/(?:explore-ai|prototype)|resume)/[a-zA-Z0-9_-]+\.(?:webp|png|jpe?g)$~D', $url)) {
            $path = public_path(ltrim($url, '/'));
            return is_file($path) ? @getimagesize($path) : false;
        }
        $disk = Storage::disk('public');
        $prefix = $disk->url('homepage/');
        if (! str_starts_with($url, $prefix)) return false;
        $name = substr($url, strlen($prefix));
        if (! preg_match('~^[a-zA-Z0-9_-]+\.(?:webp|png|jpe?g)$~D', $name)) return false;
        try {
            $stream = $disk->readStream('homepage/'.$name);
        } catch (FilesystemException) {
            return false;
        }
        if (! is_resource($stream)) return false;
        try {
            $bytes = stream_get_contents($stream, 2 * 1024 * 1024 + 1);
            return is_string($bytes) && strlen($bytes) <= 2 * 1024 * 1024 ? @getimagesizefromstring($bytes) : false;
        } finally {
            fclose($stream);
        }
    }
}
