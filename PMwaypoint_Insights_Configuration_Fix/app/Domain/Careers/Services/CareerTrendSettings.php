<?php

namespace App\Domain\Careers\Services;

use Illuminate\Support\Facades\DB;

final class CareerTrendSettings
{
    public const MAX_ROTATION_ENTRIES = 200;

    public const BODY_GUIDANCE = 'Write a coherent, evidence-based newsroom article with a natural opening, logical paragraphs and topic-specific headings only where useful. Explain the significance and practical implications where supported; include local relevance only when verified. Avoid repetitive or forced sections. Attribute material claims and distinguish evidence from interpretation.';
    public const LEGACY_GUIDANCE = ['template_opening', 'template_key_findings', 'template_why_it_matters', 'template_local_relevance', 'template_next_steps'];

    public const PROTOTYPE_PROMPT = "Analyze verified news, job postings and project data for the selected market. Identify evidence-supported opportunities and hiring trends. Synthesize into an authoritative journalistic news article with:\n- Bold editorial headline\n- Contextual subheading\n- Key opportunities and hiring trends\n- In-demand skills and competencies\n- AI Insight / Key Takeaway box\n\nTone: Professional, analytical, newsroom-style.\nLength: 400–600 words.\nAttribute all material claims to verified sources. Never invent findings.";

    public static function sectionFields(string $section): array
    {
        return match ($section) {
            'content' => ['rss_enabled','rss_urls','crawl_frequency','preferred_domains','lookback_days','minimum_sources','max_sources','research_max_tool_calls','research_daily_limit','research_retry','research_attempts'],
            'ai' => ['keywords','topics','excluded_topics','topic_cooldown','similarity_threshold','beginner','intermediate','advanced','report_guidance','quality_instructions','template_title','template_summary','template_tone', ...array_keys(self::SECTION_GUIDANCE),'template_body','preferred_tags','cover_enabled','cover_prompt','article_type','lookback_days','evergreen_override','history_days','quality_minimum','quality_enabled','publishing_mode','automation_enabled','generation_mode','frequency','publish_days','publish_times','timezone','lead_hours'],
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
        'article_type' => ['News Update' => 'News Update', 'Trend Analysis' => 'Trend Analysis', 'Research Insight' => 'Research Insight', 'Market / Career Outlook' => 'Market / Career Outlook'],
        'article_length' => ['standard' => 'Standard (250–400 words)', 'brief' => 'Brief (120–200 words)', 'editorial' => 'Editorial (400–600 words)'],
        'sections' => ['article_body' => 'Article Body / Editorial Content', 'key_takeaway' => 'AI Key Takeaway (optional)', 'sources' => 'Sources & links (required)'],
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
        'template_article_body' => self::BODY_GUIDANCE,
        'template_key_takeaway' => '',
        'template_sources' => 'Use named publishers, exact report titles, original publication dates and direct retrieved URLs. Attach source IDs beside material claims.',
        'template_image' => 'Provide a subject-specific editorial illustration brief and meaningful alt text. Follow the saved image connection aspect ratio; do not specify a separate ratio. No misleading charts, fake logos or fabricated documentary imagery.',
    ];

    private const LEGACY_SECTION_GUIDANCE = [
        'template_opening' => 'Report the development, named source and original event or report date in 1–2 short paragraphs, without a heading.',
        'template_key_findings' => 'Explain 2–4 verified findings with a natural, topic-specific heading. Attribute figures and preserve dates, units and uncertainty.',
        'template_why_it_matters' => 'Explain the impact on project professionals, organisations or careers. Distinguish editorial interpretation from reported facts.',
        'template_local_relevance' => 'Explain relevance to Bangladesh or South Asia only when supported by evidence. Never infer local figures from global data.',
        'template_next_steps' => 'Provide 1–3 realistic actions or developments to watch. Omit if not useful.',
    ];

    public static function defaults(): array
    {
        return [
            ...self::SECTION_GUIDANCE,
            ...self::LEGACY_SECTION_GUIDANCE,
            'automation_enabled' => false, 'keywords' => '', 'excluded_topics' => '',
            'insights_configuration' => [], 'insights_configuration_saved_sections' => [],
            'rss_enabled' => false, 'rss_urls' => '', 'crawl_frequency' => 'hourly',
            'automatic_research' => true, 'research_max_tool_calls' => '2', 'research_daily_limit' => '20', 'max_sources' => '8', 'history_days' => '90',
            'quality_enabled' => true, 'quality_minimum' => '85', 'research_attempts' => '3',
            'research_retry' => true, 'unique_titles' => true, 'preferred_domains' => '',
            'topic_cooldown' => 1, 'similarity_threshold' => 80, 'beginner' => 30, 'intermediate' => 50, 'advanced' => 20,
            'report_guidance' => 'Cover real developments in project management and related professions worldwide. Use specific, evidence-supported examples and explain practical implications without inventing scenarios or local impact.',
            'quality_instructions' => 'Assess factual support, credibility, relevance, originality and practical usefulness. Do not reward unsupported claims.',
            'cover_enabled' => true, 'cover_prompt' => '', 'evergreen_override' => false,
            'template_title' => 'Write an evidence-based headline of 8–16 words. Lead with the finding; avoid generic report names, date-only titles and clickbait.',
            'template_tone' => 'Professional, analytical, newsroom-style English. Separate verified evidence from editorial interpretation.',
            'preferred_tags' => '',
            'template_summary' => 'Explain what changed and why it matters in 25–45 words.',
            'template_body' => 'Analyze verified news, job postings and project data relevant to the configured topic and market. Write an authoritative journalistic article with a specific editorial headline, contextual summary, 2–4 evidence-based findings, key opportunities and trends, relevant skills and competencies, and a concise evidence-based key takeaway. Attribute all material claims and list sources. Do not invent hiring surges or local impact.',
            'generation_mode' => 'single', 'publish_days' => ['0'], 'publish_times' => ['09:00'], 'prototype_template' => false, 'custom_schedule' => false,
            'ai_provider' => 'openai', 'frequency' => 'weekly', 'articles_per_day' => '1', 'publish_day' => '0', 'publish_time' => '09:00',
            'timezone' => 'Asia/Dhaka', 'lead_hours' => '24', 'publishing_mode' => 'approval',
            'topics' => ['job_demand', 'skills_tools', 'certification'],
            'market' => 'Global', 'language' => 'English', 'article_type' => 'Trend Analysis', 'article_length' => 'standard',
            'title_pattern' => 'PM Career Trends | {publication_date}',
            'sections' => ['opening', 'key_findings', 'why_it_matters', 'local_relevance', 'next_steps', 'sources'], 'source_policy' => 'approved',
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
        $values = array_replace(self::defaults(), $settings, ['language' => 'English', 'market' => 'Global', 'automatic_research' => true]);
        unset($values['target_levels'], $values['excluded_domains'], $values['quality_rubric'], $values['cover_size'], $values['primary_category']); // Retire the fixed category override.
        $values['topics'] = array_values(array_unique(array_map(fn ($topic) => self::OPTIONS['topics'][$topic] ?? $topic, $values['topics'])));
        foreach (['topic_cooldown','similarity_threshold','beginner','intermediate','advanced'] as $field) $values[$field] = (int) $values[$field];
        if (($values['editorial_template_version'] ?? 1) === 2) {
            $values['sections'] = array_keys(self::OPTIONS['sections']);
            // Older guidance is retained in storage until the next save, but never sent as separate instructions.
            foreach (self::LEGACY_GUIDANCE as $key) unset($values[$key]);
        } else {
            $sections = $values['sections'];
            if (array_intersect($sections, ['executive_summary', 'hiring_signals', 'skills', 'actions'])) {
                $sections = ['opening', 'key_findings', 'why_it_matters', 'sources', 'local_relevance', ...(in_array('actions', $sections, true) ? ['next_steps'] : [])];
            }
            $values['sections'] = array_values(array_intersect(['opening', 'key_findings', 'why_it_matters', 'local_relevance', 'next_steps', 'sources'], array_unique([...$sections, ...CareerTrendArticleTemplate::REQUIRED])));
        }
        foreach (self::SECTION_GUIDANCE as $key => $default) {
            if ($key === 'template_key_takeaway') {
                $values[$key] = (string) ($values[$key] ?? '');
            } elseif (! is_string($values[$key]) || trim($values[$key]) === '') $values[$key] = $default;
        }
        // Upgrade the former built-in image instruction without overwriting custom guidance.
        if ($values['template_image'] === 'Provide a subject-specific 16:10 editorial illustration brief and meaningful alt text. No misleading charts, fake logos or fabricated documentary imagery.') {
            $values['template_image'] = self::SECTION_GUIDANCE['template_image'];
        }
        $values['include_source_links'] = $values['include_source_dates'] = true;
        $values['unique_titles'] = true;
        $values['preferred_tags'] = trim((string) $values['preferred_tags']);
        $values['insights_configuration'] = is_array($values['insights_configuration'] ?? null) ? $values['insights_configuration'] : [];
        $values['insights_configuration_saved_sections'] = InsightsConfiguration::savedSections($values);
        $values['configuration_guidance'] = InsightsConfiguration::guidance($values);
        // Legacy schedules remain unchanged until the administrator saves the new controls.
        if (empty($settings['custom_schedule'])) {
            $values['generation_mode'] = (int) $values['articles_per_day'] > 1 && $values['frequency'] === 'daily' ? 'multiple' : 'single';
            $values['publish_days'] = [(string) $values['publish_day']];
            $values['publish_times'] = [(string) $values['publish_time']];
        }
        if (! empty($values['prototype_template'])) {
            $values['article_length'] = 'editorial';
            if (($values['editorial_template_version'] ?? 1) !== 2) $values['sections'] = ['opening', 'key_findings', 'why_it_matters', 'local_relevance', 'next_steps', 'sources'];

        }
        return $values;
    }

    /** Never send a fixed title pattern alongside the editorial headline contract. */
    public static function generationSettings(array $settings): array
    {
        $settings = self::normalize($settings);
        if ($settings['unique_titles']) unset($settings['title_pattern']);
        unset($settings['auto_publish_by'], $settings['source_policy']); // Internal/legacy policy is not writer guidance.
        if (isset($settings['rotation_topic'])) {
            $settings['topics'] = [$settings['rotation_topic']];
            $settings['keywords'] = $settings['rotation_topic'];
        }
        $settings['categories'] = CareerTrendArticleTemplate::CATEGORIES;

        return $settings;
    }

    /** New admissions use the approved template. Old encrypted request snapshots remain unchanged. */
    public static function current(array $settings): array
    {
        if (($settings['editorial_template_version'] ?? 1) !== 2) {
            // Carry custom legacy field guidance forward as editorial considerations, not required sections.
            if (! isset($settings['template_article_body'])) {
                $custom = [];
                foreach (self::LEGACY_GUIDANCE as $key) {
                    $value = trim((string) ($settings[$key] ?? ''));
                    if ($value !== '' && $value !== self::LEGACY_SECTION_GUIDANCE[$key]) $custom[] = $value;
                }
                $settings['template_article_body'] = self::BODY_GUIDANCE.($custom ? "\n\nPrevious editorial guidance (use only where relevant; no fixed headings or paragraph counts):\n".implode("\n\n", $custom) : '');
            }
            $settings['editorial_template_version'] = 2;
        }
        $settings['prototype_template'] = true;
        // Replace only retired built-in prompts; preserve administrator-authored instructions.
        if (! is_string($settings['template_body'] ?? null) || trim($settings['template_body']) === ''
            || in_array($settings['template_body'], [self::PROTOTYPE_PROMPT, self::defaults()['template_body']], true)) {
            $settings['template_body'] = self::BODY_GUIDANCE;
        }
        return self::normalize($settings);
    }

    /** Explicit admin retries use the current editorial template, retaining the admitted evidence policy. */
    public static function manualTemplateSettings(array $snapshot, array $current): array
    {
        $current = self::current($current);
        return self::normalize(array_replace($snapshot, array_intersect_key($current, array_flip([
            'editorial_template_version', 'prototype_template', 'article_length', 'sections', 'template_body', 'template_title',
            'template_summary', 'template_tone', ...array_keys(self::SECTION_GUIDANCE),
            'preferred_tags', 'unique_titles', 'title_pattern', 'history_days', 'similarity_threshold', 'report_guidance', 'quality_instructions', 'quality_enabled', 'quality_minimum', 'cover_enabled', 'cover_prompt', 'insights_configuration', 'insights_configuration_saved_sections', 'configuration_guidance',
        ]))));
    }

    public function get(bool $lock = false): array
    {
        $row = DB::table('career_trend_settings')->where('id', 1)->when($lock, fn ($query) => $query->lockForUpdate())->value('settings');

        return array_diff_key(self::current($row ? json_decode($row, true, 512, JSON_THROW_ON_ERROR) : []), array_flip(['research_tool_price_usd', 'research_reserve_usd']));
    }
}
