<?php

namespace App\Domain\Careers\Services;

use Illuminate\Support\Facades\DB;

final class CareerTrendSettings
{
    public const PROTOTYPE_PROMPT = "Analyze verified news, job postings and project data for the selected market. Identify evidence-supported opportunities and hiring trends. Synthesize into an authoritative journalistic news article with:\n- Bold editorial headline\n- Contextual subheading\n- Key opportunities and hiring trends\n- In-demand skills and competencies\n- AI Insight / Key Takeaway box\n\nTone: Professional, analytical, newsroom-style.\nLength: 400–600 words.\nAttribute all material claims to verified sources. Never invent findings.";

    public static function sectionFields(string $section): array
    {
        return match ($section) {
            'content' => ['rss_enabled','rss_urls','crawl_frequency','automatic_research','preferred_domains','excluded_domains','keywords','target_levels','market','lookback_days','minimum_sources','max_sources','topics','excluded_topics','evergreen_override','research_max_tool_calls','research_daily_limit','research_retry','research_attempts'],
            'ai' => ['template_body','primary_category','preferred_tags','cover_enabled','cover_prompt','cover_size','article_type','lookback_days','evergreen_override','history_days','quality_minimum','quality_enabled','publishing_mode','automation_enabled','generation_mode','frequency','publish_days','publish_times','timezone','lead_hours'],
            'schedule' => ['publishing_mode','automation_enabled','generation_mode','frequency','publish_days','publish_times','timezone','lead_hours'],
            default => [],
        };
    }

    public const OPTIONS = [
        'frequency' => ['weekly' => 'Weekly', 'daily' => 'Daily'],
        'generation_mode' => ['single' => 'Single', 'multiple' => 'Multiple'],
        'crawl_frequency' => ['hourly' => 'Hourly', 'daily' => 'Daily'],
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
        'article_length' => ['standard' => 'Standard (250–400 words)', 'brief' => 'Brief (120–200 words)', 'editorial' => 'Editorial (400–600 words)'],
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
            'rss_enabled' => false, 'rss_urls' => '', 'crawl_frequency' => 'hourly',
            'automatic_research' => true, 'research_max_tool_calls' => '2', 'research_daily_limit' => '20', 'max_sources' => '8', 'history_days' => '90',
            'quality_enabled' => true, 'quality_minimum' => '85', 'research_attempts' => '3',
            'research_retry' => true, 'unique_titles' => true, 'preferred_domains' => '',
            'excluded_domains' => '', 'quality_instructions' => 'Assess factual support, credibility, relevance, originality and practical usefulness. Do not reward unsupported claims.',
            'cover_enabled' => true, 'cover_prompt' => '', 'cover_size' => '1280x800', 'evergreen_override' => false,
            'template_title' => 'Write an evidence-based headline of 8–16 words. Lead with the finding; avoid generic report names, date-only titles and clickbait.',
            'template_tone' => 'Professional, analytical, newsroom-style English. Separate verified evidence from editorial interpretation.',
            'preferred_tags' => '',
            'template_summary' => 'Explain what changed and why it matters in 25–45 words.',
            'template_body' => 'Analyze verified news, job postings and project data relevant to the configured topic and market. Write an authoritative journalistic article with a specific editorial headline, contextual summary, 2–4 evidence-based findings, key opportunities and trends, relevant skills and competencies, and a concise evidence-based key takeaway. Attribute all material claims and list sources. Do not invent hiring surges or local impact.',
            'generation_mode' => 'single', 'publish_days' => ['0'], 'publish_times' => ['09:00'], 'prototype_template' => false, 'custom_schedule' => false,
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
        $values['preferred_tags'] = trim((string) $values['preferred_tags']);
        // Legacy schedules remain unchanged until the administrator saves the new controls.
        if (empty($settings['custom_schedule'])) {
            $values['generation_mode'] = (int) $values['articles_per_day'] > 1 && $values['frequency'] === 'daily' ? 'multiple' : 'single';
            $values['publish_days'] = [(string) $values['publish_day']];
            $values['publish_times'] = [(string) $values['publish_time']];
        }
        if (! empty($values['prototype_template'])) {
            $values['article_length'] = 'editorial';
            $values['sections'] = array_keys(self::OPTIONS['sections']);
            // One editorial prompt is authoritative; retired prompt fragments cannot conflict.
            foreach (array_keys(self::SECTION_GUIDANCE) as $key) $values[$key] = self::SECTION_GUIDANCE[$key];
            foreach (['template_title', 'template_summary', 'template_tone'] as $key) $values[$key] = self::defaults()[$key];
            $values['template_key_findings'] = 'Present the key opportunities and evidence-supported trends in 2–4 paragraphs. Use a natural editorial heading.';
            $values['template_why_it_matters'] = 'Explain in-demand skills, competencies and implications when evidence supports them. The final paragraph is a concise, evidence-based AI Key Takeaway.';
        }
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

    /** New admissions use the approved template. Old encrypted request snapshots remain unchanged. */
    public static function current(array $settings): array
    {
        if (empty($settings['prototype_template'])) {
            $settings['prototype_template'] = true;
            $settings['template_body'] = self::PROTOTYPE_PROMPT;
        }
        return self::normalize($settings);
    }

    /** Explicit admin retries use the current editorial template, retaining the admitted evidence policy. */
    public static function manualTemplateSettings(array $snapshot, array $current): array
    {
        $current = self::current($current);
        return self::normalize(array_replace($snapshot, array_intersect_key($current, array_flip([
            'prototype_template', 'article_length', 'sections', 'template_body', 'template_title',
            'template_summary', 'template_tone', ...array_keys(self::SECTION_GUIDANCE),
            'preferred_tags', 'unique_titles', 'title_pattern', 'history_days',
        ]))));
    }

    public function get(): array
    {
        $row = DB::table('career_trend_settings')->where('id', 1)->value('settings');

        return array_diff_key(self::current($row ? json_decode($row, true, 512, JSON_THROW_ON_ERROR) : []), array_flip(['research_tool_price_usd', 'research_reserve_usd']));
    }
}
