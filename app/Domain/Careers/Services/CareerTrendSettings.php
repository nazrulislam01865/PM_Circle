<?php

namespace App\Domain\Careers\Services;

use Illuminate\Support\Facades\DB;

final class CareerTrendSettings
{
    public const OPTIONS = [
        'frequency' => ['weekly' => 'Weekly', 'daily' => 'Every day'],
        'publish_day' => ['0' => 'Sunday', '1' => 'Monday', '2' => 'Tuesday', '3' => 'Wednesday', '4' => 'Thursday', '5' => 'Friday', '6' => 'Saturday'],
        'timezone' => ['Asia/Dhaka' => 'Asia/Dhaka', 'UTC' => 'UTC', 'Asia/Kolkata' => 'Asia/Kolkata', 'Asia/Dubai' => 'Asia/Dubai', 'Asia/Singapore' => 'Asia/Singapore'],
        'lead_hours' => ['12' => '12 hours before publishing', '24' => '24 hours before publishing', '48' => '48 hours before publishing', '72' => '72 hours before publishing'],
        'publishing_mode' => ['approval' => 'Require editor approval'],
        'topics' => ['job_demand' => 'PM job demand', 'skills_tools' => 'Skills & tools', 'certification' => 'Certification trends', 'ai' => 'AI at work', 'business_analysis' => 'Business analysis'],
        'target_levels' => ['coordinator' => 'Coordinator', 'project_manager' => 'Project Manager', 'senior_pm' => 'Senior PM'],
        'market' => ['Bangladesh' => 'Bangladesh', 'Global' => 'Global'],
        'sections' => ['executive_summary' => 'Executive summary', 'hiring_signals' => 'Hiring signals', 'skills' => 'Skills to watch', 'actions' => 'Recommended actions', 'sources' => 'Sources & links'],
        'source_policy' => ['approved' => 'Approved / previously verified sources only'],
        'max_sources' => ['3'=>'3','4'=>'4','5'=>'5','6'=>'6','7'=>'7','8'=>'8'],
        'history_days' => ['30'=>'30 days','60'=>'60 days','90'=>'90 days'],
        'quality_minimum' => ['70'=>'70','75'=>'75','80'=>'80','85'=>'85','90'=>'90','95'=>'95'],
        'research_attempts' => ['1'=>'1','2'=>'2','3'=>'3'],
        'lookback_days' => ['7' => '7 days', '14' => '14 days', '30' => '30 days', '60' => '60 days', '90' => '90 days'],
        'minimum_sources' => ['2' => '2', '3' => '3', '4' => '4', '5' => '5', '6' => '6', '7' => '7', '8' => '8'],
        'insufficient_sources' => ['hold' => 'Hold for review'],
    ];

    public static function defaults(): array
    {
        return [
            'automation_enabled' => false, 'keywords' => '',
            'automatic_research' => true, 'research_max_tool_calls' => '2', 'research_daily_limit' => '20', 'max_sources' => '8', 'history_days' => '90',
            'quality_enabled' => true, 'quality_minimum' => '85', 'research_attempts' => '3',
            'research_retry' => true, 'unique_titles' => true, 'preferred_domains' => '',
            'excluded_domains' => '', 'quality_instructions' => 'Assess factual support, credibility, relevance, originality and practical usefulness. Do not reward unsupported claims.',
            'cover_enabled' => true, 'cover_prompt' => '',
            'template_title' => 'Write a concise, specific, evidence-based headline that highlights the main finding. Avoid generic report names, date-only titles, clickbait and unsupported claims.',
            'template_tone' => 'Use clear, professional language. Separate evidence from interpretation.',
            'template_summary' => 'Summarize the most useful evidence and its implications in a short paragraph.',
            'template_body' => 'Use the selected report sections. Explain evidence, practical implications and actions for the audience. Cite verified sources and avoid unsupported claims.',
            'ai_provider' => 'openai', 'frequency' => 'weekly', 'publish_day' => '0', 'publish_time' => '09:00',
            'timezone' => 'Asia/Dhaka', 'lead_hours' => '24', 'publishing_mode' => 'approval',
            'topics' => ['job_demand', 'skills_tools', 'certification'],
            'target_levels' => ['coordinator', 'project_manager', 'senior_pm'],
            'market' => 'Bangladesh', 'language' => 'English',
            'title_pattern' => 'PM Career Trends | {publication_date}',
            'sections' => array_keys(self::OPTIONS['sections']), 'source_policy' => 'approved',
            'lookback_days' => '30', 'minimum_sources' => '3', 'include_source_links' => true,
            'include_source_dates' => true, 'insufficient_sources' => 'hold',
        ];
    }

    public static function keywords(array $settings): array
    {
        return \App\Domain\DailyChallenge\Services\WorkspaceRules::list((string) ($settings['keywords'] ?? ''), '/[,\r\n]+/');
    }

    /** Normalize legacy settings, including queued snapshots, to the supported report language. */
    public static function normalize(array $settings): array
    {
        return array_replace(self::defaults(), $settings, ['language' => 'English']);
    }

    /** The fixed pattern is an alternative to unique AI-written headlines, not competing guidance. */
    public static function generationSettings(array $settings): array
    {
        $settings = self::normalize($settings);
        if ($settings['unique_titles']) unset($settings['title_pattern']);

        return $settings;
    }

    public function get(): array
    {
        $row = DB::table('career_trend_settings')->where('id', 1)->value('settings');

        return array_diff_key(self::normalize($row ? json_decode($row, true, 512, JSON_THROW_ON_ERROR) : []), array_flip(['research_tool_price_usd', 'research_reserve_usd']));
    }
}
