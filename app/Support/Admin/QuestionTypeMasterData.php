<?php

namespace App\Support\Admin;

use App\Models\MasterDataOption;
use App\Services\Learning\QuestionAnswers;

/** Shared authoring catalog. Stored codes are stable scoring contracts, not display labels. */
final class QuestionTypeMasterData
{
    public const CATEGORY = 'question_type';
    public const GROUPS = [self::CATEGORY => 'Question types'];
    public const DEFAULT = 'single_choice';

    /** Supported answer behaviours; availability is controlled exclusively by catalog rows. */
    public static function definitions(): array
    {
        return [
            'single_choice' => 'Single choice', 'multiple_choice' => 'Multiple choice',
            'true_false' => 'True / False', 'fill_blank' => 'Fill in the blank',
            'numeric' => 'Numeric answer', 'open_ended' => 'Open-ended',
        ];
    }

    public static function supported(string $module): array
    {
        return match ($module) {
            'course', 'pmp' => QuestionAnswers::TYPES,
            default => [],
        };
    }

    public static function filter(array $options, string $module): array
    {
        return array_values(array_filter($options, fn (array $option) => in_array($option['value'], self::supported($module), true)));
    }

    public static function options(string $module): array
    {
        return MasterDataOption::query()->where('category', self::CATEGORY)
            ->where('is_active', true)->whereIn('value', self::supported($module))
            ->orderBy('sort_order')->orderBy('id')->get(['value', 'label'])
            ->map(fn (MasterDataOption $option) => ['value' => $option->value, 'label' => $option->label])->all();
    }
}
