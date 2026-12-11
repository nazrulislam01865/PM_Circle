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
        'publishing_mode' => ['approval' => 'Require editor approval', 'automatic' => 'Automatically publish validated scheduled articles'],
        'articles_per_day' => ['1' => '1 article', '2' => '2 articles', '3' => '3 articles'],
        'topics' => ['job_demand' => 'PM job demand', 'skills_tools' => 'Skills & tools', 'certification' => 'Certification trends', 'ai' => 'AI at work', 'business_analysis' => 'Business analysis'],
        'target_levels' => ['coordinator' => 'Coordinator', 'project_manager' => 'Project Manager', 'senior_pm' => 'Senior PM'],
        'market' => ['Bangladesh' => 'Bangladesh', 'Global' => 'Global', 'South Asia' => 'South Asia'],
        'primary_category' => ['auto' => 'Automatic — choose from approved categories', 'Industry Trends' => 'Industry Trends', 'Career Trends' => 'Career Trends', 'AI & Technology' => 'AI & Technology', 'Skills & Certification' => 'Skills & Certification', 'Project Management & Agile' => 'Project Management & Agile', 'Research & Reports' => 'Research & Reports', 'Business & Economy' => 'Business & Economy'],
        'article_type' => ['News Update' => 'News Update', 'Trend Analysis' => 'Trend Analysis', 'Research Insight' => 'Research Insight', 'Market / Career Outlook' => 'Market / Career Outlook'],
        'article_length' => ['standard' => 'Standard (250–400 words)', 'brief' => 'Brief (120–200 words)'],
        'sections' => ['opening' => 'Opening (required)', 'key_findings' => 'Key findings (required)', 'why_it_matters' => 'Why it matters (required)', 'local_relevance' => 'Local relevance (when supported)', 'next_steps' => 'What to watch / practical next steps (optional)', 'sources' => 'Sources & links (required)'],
        'source_policy' => ['approved' => 'Approved / previously verified sources only'],
        'max_sources' => ['3'=>'3','4'=>'4','5'=>'5','6'=>'6','7'=>'7','8'=>'8'],
        'history_days' => ['30'=>'30 days','60'=>'60 days','90'=>'90 days'],
        'quality_minimum' => ['70'=>'70','75'=>'75','80'=>'80','85'=>'85','90'=>'90','95'=>'95'],
        'research_attempts' => ['1'=>'1','2'=>'2','3'=>'3'],
        'lookback_days' => ['3' => '72 hours (conservative for date-only sources)', '7' => '7 days', '14' => '14 days', '30' => '30 days', '60' => '60 days', '90' => '90 days', '365' => '12 months'],
        'minimum_sources' => ['1' => '1', '2' => '2', '3' => '3', '4' => '4', '5' => '5', '6' => '6', '7' => '7', '8' => '8'],
        'insufficient_sources' => ['hold' => 'Hold for review'],
    ];

    /** Section guidance is editable; the document's structural limits are not. */
    public const SECTION_GUIDANCE = [
        'template_metadata' => 'Select one approved category and article type, identify the supported geography and original event date, and supply 3–5 distinct relevant tags.',
        'template_opening' => 'Report the development, named source and original event or report date in 1–2 short paragraphs, without a heading.',
        'template_key_findings' => 'Explain 2–4 verified findings with a natural, topic-specific heading. Attribute figures and preserve dates, units and uncertainty.',
        'template_why_it_matters' => 'Explain the impact on project professionals, organisations or careers. Distinguish editorial interpretation from reported facts.',
        'template_local_relevance' => 'Explain relevance to Bangladesh or South Asia only when supported by evidence. Never infer local figures from global data.',
        'template_next_steps' => 'Provide 1–3 realistic actions or developments to watch. Omit if not useful.',
        'template_sources' => 'Use named publishers, exact report titles, original publication dates and direct retrieved URLs. Attach source IDs beside material claims.',
        'template_image' => 'Provide a subject-specific 16:10 editorial illustration brief and meaningful alt text. No misleading charts, fake logos or fabricated documentary imagery.',
    ];

    public static function defaults(): array
    {
        return [
            ...self::SECTION_GUIDANCE,
            'automation_enabled' => false, 'keywords' => '', 'excluded_topics' => '',
            'automatic_research' => true, 'research_max_tool_calls' => '2', 'research_daily_limit' => '20', 'max_sources' => '8', 'history_days' => '90',
            'quality_enabled' => true, 'quality_minimum' => '85', 'research_attempts' => '3',
            'research_retry' => true, 'unique_titles' => true, 'preferred_domains' => '',
            'excluded_domains' => '', 'quality_instructions' => 'Assess factual support, credibility, relevance, originality and practical usefulness. Do not reward unsupported claims.',
            'cover_enabled' => true, 'cover_prompt' => '', 'cover_size' => '1280x800', 'evergreen_override' => false,
            'template_title' => 'Write an evidence-based headline of 8–16 words. Lead with the finding; avoid generic report names, date-only titles and clickbait.',
            'template_tone' => 'Use clear, professional language. Separate evidence from interpretation.',
            'template_summary' => 'Explain what changed and why it matters in 25–45 words.',
            'template_body' => 'Report the development, source and date; explain 2–4 verified findings and why they matter. Include local relevance and practical next steps only when useful and supported. Attribute claims and list sources.',
            'ai_provider' => 'openai', 'frequency' => 'weekly', 'articles_per_day' => '1', 'publish_day' => '0', 'publish_time' => '09:00',
            'timezone' => 'Asia/Dhaka', 'lead_hours' => '24', 'publishing_mode' => 'approval',
            'topics' => ['job_demand', 'skills_tools', 'certification'],
            'target_levels' => ['coordinator', 'project_manager', 'senior_pm'],
            'market' => 'Bangladesh', 'language' => 'English', 'article_type' => 'Trend Analysis', 'article_length' => 'standard', 'primary_category' => 'auto',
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
        $values = array_replace(self::defaults(), $settings, ['language' => 'English']);
        // Legacy career-report section names migrate in memory; preserve unrelated saved settings.
        $sections = $values['sections'];
        if (array_intersect($sections, ['executive_summary', 'hiring_signals', 'skills', 'actions'])) {
            $sections = ['opening', 'key_findings', 'why_it_matters', 'sources', 'local_relevance', ...(in_array('actions', $sections, true) ? ['next_steps'] : [])];
        }
        $values['sections'] = array_values(array_intersect(array_keys(self::OPTIONS['sections']), array_unique([...$sections, ...CareerTrendArticleTemplate::REQUIRED])));
        foreach (self::SECTION_GUIDANCE as $key => $default) {
            if (! is_string($values[$key]) || trim($values[$key]) === '') $values[$key] = $default;
        }
        $values['include_source_links'] = $values['include_source_dates'] = true;
        $values['unique_titles'] = true;
        return $values;
    }

    /** Never send a fixed title pattern alongside the editorial headline contract. */
    public static function generationSettings(array $settings): array
    {
        $settings = self::normalize($settings);
        if ($settings['unique_titles']) unset($settings['title_pattern']);
        unset($settings['auto_publish_by']); // Never send administrator identifiers to the writer.
        $settings['categories'] = $settings['primary_category'] === 'auto' ? CareerTrendArticleTemplate::CATEGORIES : [$settings['primary_category']];

        return $settings;
    }

    public function get(): array
    {
        $row = DB::table('career_trend_settings')->where('id', 1)->value('settings');

        return array_diff_key(self::normalize($row ? json_decode($row, true, 512, JSON_THROW_ON_ERROR) : []), array_flip(['research_tool_price_usd', 'research_reserve_usd']));
    }
}
