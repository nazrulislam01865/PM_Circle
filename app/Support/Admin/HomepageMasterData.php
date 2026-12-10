<?php

namespace App\Support\Admin;

use App\Models\MasterDataOption;
use App\Support\Onboarding\SignupMasterData;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\Route;
use Illuminate\Http\Request;
use Symfony\Component\HttpKernel\Exception\NotFoundHttpException;
use Symfony\Component\HttpKernel\Exception\MethodNotAllowedHttpException;

/** Source for the admin editor's supported dropdown categories. */
final class HomepageMasterData
{
    // Navigation links are managed separately from dropdown-only master data.
    public const NAVIGATION_GROUPS = [
        'header_menu' => 'Header menu',
    ];

    public const DROPDOWN_GROUPS = [
        'careers_location' => 'Opportunity locations',
        'careers_type' => 'Employment types',
    ];

    public const EDITORIAL_IMAGE_RATIO = 'editorial_image_ratio';

    public const EDITORIAL_IMAGE_GROUPS = [
        self::EDITORIAL_IMAGE_RATIO => 'Editorial image aspect ratios',
    ];

    public const CAREER_TREND_GROUPS = [
        'career_trend_topic' => 'Career Trends topics',
        'career_trend_target_level' => 'Career Trends target levels',
    ];

    // Retain historical footer destinations as suggestions, not a separate editable menu.
    public const GROUPS = self::NAVIGATION_GROUPS + ['footer_menu' => 'Footer destinations'] + self::DROPDOWN_GROUPS;

    /** Signup choices share the existing admin master-data editor, not the homepage editor. */
    public static function editableDropdownGroups(): array
    {
        return self::CAREER_TREND_GROUPS + self::EDITORIAL_IMAGE_GROUPS + SignupMasterData::GROUPS + CourseMasterData::GROUPS + InterviewMasterData::GROUPS + DailyChallengeMasterData::GROUPS + PmpClassificationMasterData::GROUPS;
    }

    // Icons are implemented in the existing frontend and require a code release to add a new kind.
    public const ICON_VALUES = [
        'pathway_step_icon' => ['direction', 'learn', 'exams', 'skills', 'community'],
        'pathway_exam_icon' => ['pmp', 'scrum', 'simulation'],
        'skills_icon' => ['practice', 'scrum', 'simulation'],
        'careers_feature_icon' => ['learn', 'discuss', 'jobs', 'resume'],
        'careers_opportunity_icon' => ['manager', 'analyst', 'scrum'],
    ];

    public static function categories(bool $navigation = false): array
    {
        $groups = $navigation ? self::NAVIGATION_GROUPS : self::editableDropdownGroups();

        return collect($groups)->map(fn (string $label, string $value) => [
            'value' => $value,
            'label' => $label,
            'can_add' => ! isset(PmpClassificationMasterData::GROUPS[$value]) && ! in_array($value, ['course_access', 'course_question_kind', 'course_question_difficulty', 'course_resource_kind', 'interview_mode', 'daily_challenge_frequency', 'daily_challenge_weekday'], true),
            'is_icon' => false,
        ])->values()->all();
    }

    public static function options(bool $includeInactive = false, ?array $categories = null): array
    {
        $categories ??= array_keys(self::GROUPS);
        $query = MasterDataOption::query()->orderBy('sort_order')->orderBy('id');
        if (! $includeInactive) {
            $query->where('is_active', true);
        }
        if ($categories !== null) {
            $query->whereIn('category', $categories);
        }

        return $query->get(['id', 'category', 'value', 'label', 'sort_order', 'is_active'])
            ->groupBy('category')->map(fn (Collection $rows) => $rows->map(fn (MasterDataOption $row) => [
                'id' => $row->id,
                'value' => $row->value,
                'label' => $row->label,
                'sort_order' => $row->sort_order,
                'is_active' => $row->is_active,
            ])->values()->all())->all();
    }

    public static function isAllowedNewValue(string $category, string $value): bool
    {
        if (isset(PmpClassificationMasterData::GROUPS[$category])) {
            return in_array($value, PmpClassificationMasterData::supported($category), true);
        }
        if ($category === QuestionTypeMasterData::CATEGORY) {
            return in_array($value, QuestionTypeMasterData::supported('course'), true);
        }
        if ($category === self::EDITORIAL_IMAGE_RATIO) {
            return EditorialImageRatio::normalize($value) === $value;
        }
        if (! array_key_exists($category, self::GROUPS) && ! array_key_exists($category, self::CAREER_TREND_GROUPS) && ! array_key_exists($category, SignupMasterData::GROUPS) && ! array_key_exists($category, CourseMasterData::GROUPS) && ! array_key_exists($category, InterviewMasterData::GROUPS) && ! array_key_exists($category, DailyChallengeMasterData::GROUPS)) {
            return false;
        }
        if (isset(self::ICON_VALUES[$category])) {
            return in_array($value, self::ICON_VALUES[$category], true);
        }
        if (isset(InterviewMasterData::GROUPS[$category])) {
            return InterviewMasterData::isAllowedValue($category, $value);
        }
        if (isset(DailyChallengeMasterData::GROUPS[$category])) {
            return DailyChallengeMasterData::isAllowedValue($category, $value);
        }
        if ($category === 'signup_experience') {
            return ctype_digit($value) && (string) (int) $value === $value && (int) $value <= 60;
        }
        if (in_array($category, ['signup_role', 'signup_certification'], true)) {
            return $value === trim($value)
                && mb_strlen($value) <= ($category === 'signup_role' ? 80 : 100)
                && preg_match('/^[^\p{C}<>]*[\p{L}\p{N}][^\p{C}<>]*$/uD', $value) === 1;
        }
        // Fixed choices represent application behaviors; admins may relabel/reorder/hide,
        // but cannot introduce unsupported access tiers, resource handlers or answer types.
        $fixed = [
            'course_access' => ['free', 'paid', 'pro'],
            'course_question_kind' => ['question', 'scenario'],
            'course_question_difficulty' => ['Easy', 'Moderate', 'Hard'],
            'course_resource_kind' => ['file', 'link'],
        ];
        if (isset($fixed[$category])) {
            return in_array($value, $fixed[$category], true);
        }
        if ($category === 'course_takeaway_type') {
            return preg_match('/^[a-z][a-z0-9_]{0,59}$/D', $value) === 1;
        }
        if (in_array($category, ['course_category', 'course_level'], true)) {
            return mb_strlen($value) <= ($category === 'course_level' ? 20 : 100)
                && preg_match('/^[^\p{C}<>]*[\p{L}\p{N}][^\p{C}<>]*$/uD', $value) === 1;
        }
        if (in_array($category, ['career_trend_topic', 'career_trend_target_level'], true)) {
            return mb_strlen($value) <= 160 && preg_match('/^[^\p{C}<>]*[\p{L}\p{N}][^\p{C}<>]*$/uD', $value) === 1;
        }
        if (in_array($category, ['careers_location', 'careers_type'], true)) {
            return preg_match('/^[\p{L}\p{N} .,&()\/-]{1,100}$/uD', $value) === 1;
        }
        // URL dropdowns must resolve to existing same-site GET routes. Never allow external URLs or admin endpoints.
        if (preg_match('~^/[a-z0-9/-]{0,158}$~D', $value) !== 1 || str_starts_with($value, '/admin') || str_contains($value, '//')) {
            return false;
        }
        try {
            $route = Route::getRoutes()->match(Request::create($value, 'GET'));
            return ! in_array('pm.admin', $route->gatherMiddleware(), true)
                && ! str_starts_with($route->uri(), 'admin');
        } catch (NotFoundHttpException | MethodNotAllowedHttpException $exception) {
            return false;
        }
    }

}
