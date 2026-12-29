<?php

namespace App\Domain\AI\Services;

use Illuminate\Validation\Rule;

/**
 * Administrator-configured art direction for generated covers, shared by Daily Challenge and
 * Newsletter. The screen lists the same keys in ImageRulesEditor.tsx.
 */
final class ImageRules
{
    public const STYLES = [
        'editorial' => 'Editorial illustration with a coherent scene and natural detail.',
        'flat' => 'Flat vector illustration with simple shapes and solid colour fills.',
        '3d' => 'Soft 3D conceptual render with rounded forms and gentle studio light.',
        'isometric' => 'Isometric illustration showing how the parts of the work connect.',
        'line' => 'Clean line art with a few solid colour accents.',
        'watercolor' => 'Hand-painted watercolour with soft edges and paper texture.',
        'photo' => 'Realistic editorial photograph style with natural light.',
        'monochrome' => 'Editorial monochrome photograph-style composition with a single restrained cyan accent.',
        'minimal' => 'Minimal editorial composition: clean structure, generous empty space, soft daylight and a muted palette.',
        'abstract' => 'Abstract editorial visualisation on a deep navy ground that turns the subject into a visual metaphor.',
    ];

    public const COMPOSITIONS = [
        'auto' => '',
        'focal' => 'One clear focal point with calm space around it.',
        'environment' => 'A wide view of the setting with the main activity in the foreground.',
        'closeup' => 'A close view of the most relevant object with a soft background.',
        'overhead' => 'An overhead arrangement that shows how the elements relate.',
        'layered' => 'Distinct foreground, middle and background layers.',
    ];

    public const MOODS = [
        'auto' => '',
        'calm' => 'Calm and reassuring.',
        'optimistic' => 'Bright and optimistic.',
        'energetic' => 'Energetic with a sense of movement.',
        'serious' => 'Serious and restrained.',
    ];

    public const PEOPLE = [
        'allowed' => 'People may appear when the subject calls for them, as fictional and non-identifiable figures.',
        'faceless' => 'People may appear only from behind, as silhouettes or as hands; show no faces.',
        'none' => 'Show no people or parts of people.',
    ];

    public const ICONS = [
        'none' => 'Do not add icons or symbols floating over the scene.',
        'line' => 'Where symbols help, use a few simple rounded line icons.',
        'solid' => 'Where symbols help, use a few simple solid icons.',
    ];

    /** @param list<string> $styles */
    public static function defaults(array $styles = ['editorial']): array
    {
        return ['styles' => $styles, 'composition' => 'auto', 'mood' => 'auto', 'people' => 'allowed', 'icons' => 'none', 'colors' => [], 'avoid' => ['Busy backgrounds', 'Unrelated symbols']];
    }

    public static function validation(string $key, string $presence = 'required'): array
    {
        return [
            $key => [$presence, 'array'],
            "$key.styles" => ["required_with:$key", 'array', 'min:1'], "$key.styles.*" => ['distinct', Rule::in(array_keys(self::STYLES))],
            "$key.composition" => ["required_with:$key", Rule::in(array_keys(self::COMPOSITIONS))],
            "$key.mood" => ["required_with:$key", Rule::in(array_keys(self::MOODS))],
            "$key.people" => ["required_with:$key", Rule::in(array_keys(self::PEOPLE))],
            "$key.icons" => ["required_with:$key", Rule::in(array_keys(self::ICONS))],
            "$key.colors" => ['nullable', 'array', 'max:4'], "$key.colors.*" => ['regex:/^#[0-9A-Fa-f]{6}$/D'],
            "$key.avoid" => ['nullable', 'array', 'max:12'], "$key.avoid.*" => ['string', 'max:40', 'regex:/^[\p{L}\p{N} ,&\'\/-]+$/uD'],
        ];
    }

    /** Several allowed styles take turns, keyed by a stable number so a retry keeps the same style. */
    public static function style(array $rules, int $seed): string
    {
        $styles = array_values(array_intersect($rules['styles'] ?? [], array_keys(self::STYLES))) ?: ['editorial'];

        return self::STYLES[$styles[abs($seed) % count($styles)]];
    }

    /** Everything except the style, as prompt sentences. */
    public static function direction(array $rules): string
    {
        $lines = array_filter([
            ($composition = self::COMPOSITIONS[$rules['composition'] ?? 'auto'] ?? '') !== '' ? 'Composition: '.$composition : null,
            ($mood = self::MOODS[$rules['mood'] ?? 'auto'] ?? '') !== '' ? 'Mood: '.$mood : null,
            'People: '.(self::PEOPLE[$rules['people'] ?? 'allowed'] ?? self::PEOPLE['allowed']),
            'Icons: '.(self::ICONS[$rules['icons'] ?? 'none'] ?? self::ICONS['none']),
            ($rules['colors'] ?? []) ? 'Colour palette: build the image mainly from '.implode(', ', $rules['colors']).'.' : null,
            ($rules['avoid'] ?? []) ? 'Avoid: '.implode('; ', $rules['avoid']).'.' : null,
        ]);

        return implode("\n", $lines);
    }

    /** The block added to a cover prompt when an administrator has saved image settings. */
    public static function prompt(array $rules, int $seed, string $instructions = ''): string
    {
        $instructions = mb_substr(trim($instructions), 0, 1000);

        return "\nAdministrator image settings. These replace any conflicting style or composition suggestion above, but never the safety rules or canvas size."
            ."\nStyle: ".self::style($rules, $seed)
            ."\n".self::direction($rules)
            .($instructions !== '' ? "\nExtra instructions: ".$instructions : '');
    }
}
