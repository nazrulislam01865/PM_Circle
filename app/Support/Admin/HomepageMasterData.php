<?php

namespace App\Support\Admin;

use App\Models\MasterDataOption;
use App\Support\ApplicationPath;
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

    public const INSIGHT_CONFIGURATION_GROUPS = [
        'insight_cfg_research_discovery_mode' => 'research.discoveryMode choices',
        'insight_cfg_research_source_classes' => 'research.sourceClasses choices',
        'insight_cfg_research_failure_action' => 'research.failureAction choices',
        'insight_cfg_evidence_research_current' => 'evidence.researchCurrent choices',
        'insight_cfg_evidence_opinion' => 'evidence.opinion choices',
        'insight_cfg_evidence_background' => 'evidence.background choices',
        'insight_cfg_evidence_primary_exception' => 'evidence.primaryException choices',
        'insight_cfg_evidence_broad_claims' => 'evidence.broadClaims choices',
        'insight_cfg_evidence_conflicts' => 'evidence.conflicts choices',
        'insight_cfg_evidence_unreachable' => 'evidence.unreachable choices',
        'insight_cfg_evidence_storage_retention' => 'evidence.storageRetention choices',
        'insight_cfg_research_depth' => 'research.depth choices',
        'insight_cfg_research_verification' => 'research.verification choices',
        'insight_cfg_writing_readability' => 'writing.readability choices',
        'insight_cfg_writing_headings' => 'writing.headings choices',
        'insight_cfg_writing_blocks' => 'writing.blocks choices',
        'insight_cfg_writing_emphasis' => 'writing.emphasis choices',
        'insight_cfg_writing_table_preference' => 'writing.tablePreference choices',
        'insight_cfg_writing_quote_preference' => 'writing.quotePreference choices',
        'insight_cfg_writing_chart_preference' => 'writing.chartPreference choices',
        'insight_cfg_writing_callout_preference' => 'writing.calloutPreference choices',
        'insight_cfg_writing_takeaway' => 'writing.takeaway choices',
        'insight_cfg_writing_inline_citations' => 'writing.inlineCitations choices',
        'insight_cfg_writing_source_list' => 'writing.sourceList choices',
        'insight_cfg_writing_structure' => 'writing.structure choices',
        'insight_cfg_writing_style' => 'writing.style choices',
        'insight_cfg_writing_typography' => 'writing.typography choices',
        'insight_cfg_writing_chart_types' => 'writing.chartTypes choices',
        'insight_cfg_quality_sensitive_hold' => 'quality.sensitiveHold choices',
        'insight_cfg_quality_soft_override' => 'quality.softOverride choices',
        'insight_cfg_quality_workflow' => 'quality.workflow choices',
        'insight_cfg_media_style' => 'media.style choices',
        'insight_cfg_media_cover_failure' => 'media.coverFailure choices',
        'insight_cfg_media_cover_timing' => 'media.coverTiming choices',
        'insight_cfg_media_file_types' => 'media.fileTypes choices',
        'insight_cfg_media_caption_alt' => 'media.captionAlt choices',
        'insight_cfg_media_composition' => 'media.composition choices',
        'insight_cfg_media_palette' => 'media.palette choices',
        'insight_cfg_media_background' => 'media.background choices',
        'insight_cfg_media_icons' => 'media.icons choices',
        'insight_cfg_media_text' => 'media.text choices',
        'insight_cfg_media_overlay_font' => 'media.overlayFont choices',
        'insight_cfg_media_data_visual' => 'media.dataVisual choices',
        'insight_cfg_publishing_days' => 'publishing.days choices',
        'insight_cfg_publishing_timezone' => 'publishing.timezone choices',
        'insight_cfg_publishing_late_approval' => 'publishing.lateApproval choices',
        'insight_cfg_publishing_missed_slots' => 'publishing.missedSlots choices',
        'insight_cfg_access_default' => 'access.default choices',
        'insight_cfg_access_preview_mode' => 'access.previewMode choices',
        'insight_cfg_feed_ranking' => 'feed.ranking choices',
        'insight_cfg_feed_filters' => 'feed.filters choices',
        'insight_cfg_feed_navigation' => 'feed.navigation choices',
        'insight_cfg_feed_source_label' => 'feed.sourceLabel choices',
        'insight_cfg_notifications_channels' => 'notifications.channels choices',
        'insight_cfg_monitor_dashboard_range' => 'monitor.dashboardRange choices',
        'insight_cfg_monitor_audit_retention' => 'monitor.auditRetention choices',
        'insight_cfg_monitor_log_level' => 'monitor.logLevel choices',
    ];

    public const EDITORIAL_IMAGE_RATIO = 'editorial_image_ratio';

    public const EDITORIAL_IMAGE_GROUPS = [
        self::EDITORIAL_IMAGE_RATIO => 'Editorial image aspect ratios',
    ];

    public const CAREER_TREND_GROUPS = [
        'career_trend_topic' => 'Career Trends topics',
        'career_trend_target_level' => 'Career Trends target levels',
        'insight_article_type' => 'Insights article types',
        'insight_family' => 'Insights families',
        'insight_topic' => 'Insights topics',
    ];

    // Retain historical footer destinations as suggestions, not a separate editable menu.
    public const GROUPS = self::NAVIGATION_GROUPS + ['footer_menu' => 'Footer destinations'] + self::DROPDOWN_GROUPS;

    /** Signup choices share the existing admin master-data editor, not the homepage editor. */
    public static function editableDropdownGroups(): array
    {
        return [\App\Domain\Community\Queries\GrowthConversations::CATEGORY => 'Community conversation topics'] + (config('insights.enabled') ? self::CAREER_TREND_GROUPS + self::INSIGHT_CONFIGURATION_GROUPS : []) + self::EDITORIAL_IMAGE_GROUPS + ['newsletter_editorial_type' => 'Newsroom editorial types'] + SignupMasterData::GROUPS + CourseMasterData::GROUPS + InterviewMasterData::GROUPS + DailyChallengeMasterData::GROUPS + PmpClassificationMasterData::GROUPS;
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
        if ($category === \App\Domain\Community\Queries\GrowthConversations::CATEGORY) {
            return $value === trim($value) && mb_strlen($value) <= 80 && preg_match('/^[^\p{C}<>]+$/uD', $value) === 1;
        }
        if (isset(PmpClassificationMasterData::GROUPS[$category])) {
            return in_array($value, PmpClassificationMasterData::supported($category), true);
        }
        if ($category === QuestionTypeMasterData::CATEGORY) {
            return in_array($value, QuestionTypeMasterData::supported('course'), true);
        }
        if ($category === 'newsletter_editorial_type') {
            return $value === trim($value) && mb_strlen($value) <= 100
                && preg_match('/^[^\p{C}<>]*[\p{L}\p{N}][^\p{C}<>]*$/uD', $value) === 1;
        }
        if ($category === self::EDITORIAL_IMAGE_RATIO) {
            return EditorialImageRatio::normalize($value) === $value;
        }
        if (! array_key_exists($category, self::GROUPS) && ! array_key_exists($category, self::CAREER_TREND_GROUPS) && ! array_key_exists($category, self::INSIGHT_CONFIGURATION_GROUPS) && ! array_key_exists($category, SignupMasterData::GROUPS) && ! array_key_exists($category, CourseMasterData::GROUPS) && ! array_key_exists($category, InterviewMasterData::GROUPS) && ! array_key_exists($category, DailyChallengeMasterData::GROUPS)) {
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
        if (preg_match('~^/[a-z0-9/-]{0,158}$~D', $value) !== 1 || str_contains($value, '//')) {
            return false;
        }
        // Stored navigation destinations are logical application paths; routes may be mounted under /home.
        $logical = ApplicationPath::canonical($value);
        if (str_starts_with($logical, '/admin')) return false;
        if ($category === 'footer_menu' && ($logical === '/careers' || str_starts_with($logical, '/careers/'))) return false;
        try {
            $route = Route::getRoutes()->match(Request::create(ApplicationPath::url($logical), 'GET'));
            return ! in_array('pm.admin', $route->gatherMiddleware(), true)
                && ! str_starts_with(ltrim(ApplicationPath::canonical('/'.ltrim($route->uri(), '/')), '/'), 'admin');
        } catch (NotFoundHttpException | MethodNotAllowedHttpException $exception) {
            return false;
        }
    }

}
