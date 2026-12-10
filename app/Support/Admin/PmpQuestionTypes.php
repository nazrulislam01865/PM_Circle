<?php

namespace App\Support\Admin;

/** Display the shared catalog, while preserving the current PMP scoring contract. */
final class PmpQuestionTypes
{
    public const DEFAULT = 'Single Select';

    public static function options(?string $historical = null): array
    {
        return self::editorOptions(QuestionTypeMasterData::options('pmp'), $historical);
    }

    public static function editorOptions(array $rows, ?string $historical = null): array
    {
        $options = array_map(static function (array $option): array {
            $supported = $option['value'] === QuestionTypeMasterData::DEFAULT;

            return [
                'value' => $supported ? self::DEFAULT : $option['value'],
                'label' => $option['label'],
                'can_save' => $supported,
            ];
        }, $rows);

        if ($historical === self::DEFAULT && ! in_array(self::DEFAULT, array_column($options, 'value'), true)) {
            $options[] = ['value' => self::DEFAULT, 'label' => self::DEFAULT.' (retired)', 'can_save' => true];
        }

        return $options;
    }

    /** Only scoring-compatible values may be written by the editor or workbook importer. */
    public static function values(?string $historical = null): array
    {
        return array_column(array_filter(self::options($historical), fn (array $option) => $option['can_save']), 'value');
    }
}
