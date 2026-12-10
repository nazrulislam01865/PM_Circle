<?php

namespace App\Support\Admin;

use App\Models\MasterDataOption;
use App\Services\Exam\PmpQuestionContent;

/** Authoring choices are database-managed; internal values preserve exam and approval contracts. */
final class PmpClassificationMasterData
{
    public const GROUPS = [
        'pmp_exam_domain' => 'PMP exam domains',
        'pmp_question_difficulty' => 'PMP question difficulty',
        'pmp_question_approach' => 'PMP question approaches',
        'pmp_review_status' => 'PMP review statuses',
        'pmp_bank_status' => 'PMP question visibility statuses',
    ];

    public const FIELDS = [
        'domain' => 'pmp_exam_domain',
        'difficulty' => 'pmp_question_difficulty',
        'approach' => 'pmp_question_approach',
        'review_status' => 'pmp_review_status',
        'status' => 'pmp_bank_status',
    ];

    public static function supported(string $category): array
    {
        return match ($category) {
            'pmp_exam_domain' => ['People', 'Process', 'Business Environment'],
            'pmp_question_difficulty' => ['Easy', 'Moderate', 'Hard'],
            'pmp_question_approach' => PmpQuestionContent::APPROACHES,
            'pmp_review_status' => PmpQuestionContent::REVIEW_STATUSES,
            'pmp_bank_status' => ['active', 'inactive'],
            default => [],
        };
    }

    /** One bounded lookup for all classification groups; no queries per question or dropdown. */
    public static function options(array $historical = []): array
    {
        $result = array_fill_keys(array_keys(self::FIELDS), []);
        $fields = array_flip(self::FIELDS);
        $rows = MasterDataOption::query()->whereIn('category', array_keys(self::GROUPS))
            ->where('is_active', true)->orderBy('sort_order')->orderBy('id')->get(['category', 'value', 'label']);
        foreach ($rows as $row) {
            if (in_array($row->value, self::supported($row->category), true)) {
                $result[$fields[$row->category]][] = ['value' => $row->value, 'label' => $row->label];
            }
        }
        foreach ($historical as $field => $value) {
            if (isset(self::FIELDS[$field]) && is_string($value) && in_array($value, self::supported(self::FIELDS[$field]), true)
                && ! in_array($value, array_column($result[$field], 'value'), true)) {
                $result[$field][] = ['value' => $value, 'label' => $value.' (inactive)'];
            }
        }
        return $result;
    }

    public static function values(array $options): array
    {
        return array_map(static fn (array $rows) => array_column($rows, 'value'), $options);
    }
}
