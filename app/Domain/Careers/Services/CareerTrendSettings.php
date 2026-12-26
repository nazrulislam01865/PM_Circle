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
            'content' => ['rss_enabled','rss_urls','crawl_frequency','preferred_domains','lookback_days','minimum_sources','max_sources','research_max_tool_calls','research_daily_limit','research_retry','research_attempts',
                'discovery_mode','source_classes','candidate_target','publisher_explore_target','publisher_cooldown','research_depth','verification_approach','discovery_prompt','evidence_prompt','research_failure_action','trend_lookback_days','opinion_policy','background_policy','primary_exception','broad_claims_policy','conflict_policy','unreachable_source_action','research_currency','candidate_weights'],
            'ai' => ['keywords','topics','excluded_topics','topic_cooldown','similarity_threshold','beginner','intermediate','advanced','report_guidance','quality_instructions','template_title','template_summary','template_tone', ...array_keys(self::SECTION_GUIDANCE),'template_body','preferred_tags','cover_enabled','cover_prompt','article_type','lookback_days','evergreen_override','history_days','quality_minimum','quality_enabled','publishing_mode','automation_enabled','generation_mode','frequency','publish_days','publish_times','timezone','lead_hours',
                'publication_name','editorial_mission','target_audiences','geographic_coverage','editorial_tone','sensitive_content_policy','job_coverage_policy','learning_recommendations','topic_rotation_strategy','audience_focus','article_type_selection','length_deviation_policy','configured_article_types',
                'readability_level','article_structure','writing_style','heading_treatment','supported_blocks','emphasis_policy','table_preference','quote_preference','chart_preference','callout_preference','takeaway_policy','citation_style','source_list_style','reading_speed','editorial_instructions','headline_target','summary_target',
                'approval_workflow','sensitive_hold_policy','fact_check_instructions','review_instructions','review_checklist','quality_rubric_weights',
                'cover_mode','cover_style','cover_aspect','cover_dimensions','cover_composition','cover_palette','cover_background','cover_icons','cover_text_overlay','cover_failure_action','cover_timing','inline_visuals_enabled','inline_visuals_max','caption_alt_policy',
                'budget_currency','budget_per_run','budget_per_day','budget_per_month','budget_warning_pct','run_concurrency','retry_attempts','retry_delay','repair_passes','budget_exceeded_action','retry_backoff','fallback_policy',
                'late_approval_action','missed_slot_action','manual_generation_enabled','log_level','failure_alerts',
                'insights_state'],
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

        // Assemble editorial_profile from insights_state configuration for AI context.
        $settings['editorial_profile'] = self::editorialProfile($settings);
        // Assemble writing_guidelines from insights_state configuration.
        $settings['writing_guidelines'] = self::writingGuidelines($settings);
        // Assemble research_policy from insights_state configuration.
        $settings['research_policy'] = self::researchPolicy($settings);
        // Assemble media_direction from insights_state configuration.
        $settings['media_direction'] = self::mediaDirection($settings);

        return $settings;
    }

    /** Assemble editorial profile context for the AI from configured settings. */
    public static function editorialProfile(array $s): array
    {
        $profile = [];
        if (! empty($s['publication_name'])) $profile['name'] = $s['publication_name'];
        if (! empty($s['editorial_mission'])) $profile['mission'] = $s['editorial_mission'];
        if (! empty($s['target_audiences'])) $profile['audiences'] = $s['target_audiences'];
        if (! empty($s['geographic_coverage'])) $profile['geographic_coverage'] = $s['geographic_coverage'];
        if (! empty($s['editorial_tone'])) $profile['tone'] = $s['editorial_tone'];
        if (! empty($s['sensitive_content_policy'])) $profile['sensitive_policy'] = $s['sensitive_content_policy'];
        if (! empty($s['job_coverage_policy'])) $profile['job_coverage'] = $s['job_coverage_policy'];
        if (! empty($s['audience_focus'])) $profile['audience_focus'] = $s['audience_focus'];

        return $profile;
    }

    /** Assemble writing guidelines for the AI from configured settings. */
    public static function writingGuidelines(array $s): array
    {
        $guide = [];
        if (! empty($s['readability_level'])) $guide['readability'] = $s['readability_level'];
        if (! empty($s['article_structure'])) $guide['structure'] = $s['article_structure'];
        if (! empty($s['writing_style'])) $guide['style'] = $s['writing_style'];
        if (! empty($s['heading_treatment'])) $guide['headings'] = $s['heading_treatment'];
        if (! empty($s['emphasis_policy'])) $guide['emphasis'] = $s['emphasis_policy'];
        if (! empty($s['table_preference'])) $guide['tables'] = $s['table_preference'];
        if (! empty($s['quote_preference'])) $guide['quotes'] = $s['quote_preference'];
        if (! empty($s['chart_preference'])) $guide['charts'] = $s['chart_preference'];
        if (! empty($s['callout_preference'])) $guide['callouts'] = $s['callout_preference'];
        if (! empty($s['takeaway_policy'])) $guide['takeaway'] = $s['takeaway_policy'];
        if (! empty($s['citation_style'])) $guide['citation_style'] = $s['citation_style'];
        if (! empty($s['source_list_style'])) $guide['source_list'] = $s['source_list_style'];
        if (! empty($s['supported_blocks'])) $guide['allowed_blocks'] = self::mapBlockKinds($s['supported_blocks']);
        if (! empty($s['headline_target'])) $guide['headline_words'] = $s['headline_target'];
        if (! empty($s['summary_target'])) $guide['summary_words'] = $s['summary_target'];
        if (! empty($s['editorial_instructions'])) $guide['custom_instructions'] = $s['editorial_instructions'];
        if (! empty($s['reading_speed'])) $guide['reading_speed_wpm'] = $s['reading_speed'];
        if (! empty($s['preferred_chart_types'])) $guide['preferred_charts'] = $s['preferred_chart_types'];

        return $guide;
    }

    /** Extract reader-facing presentation settings configured in Section 5 (Writing & Presentation). */
    public static function readerPresentation(array $s): array
    {
        return [
            'typography' => (string) ($s['reader_typography'] ?? 'System sans-serif'),
            'fontSize' => max(14, min(24, (int) ($s['reader_font_size'] ?? 17))),
            'inlineCitations' => (string) ($s['citation_style'] ?? 'Meaningful clickable anchor text'),
            'sourceList' => (string) ($s['source_list_style'] ?? 'Consolidated unique clickable source titles'),
            'readingSpeed' => max(80, min(300, (int) ($s['reading_speed'] ?? 130))),
        ];
    }

    /** Map configured chart labels to the renderer-supported chart types. */
    public static function mapChartTypes(array $labels): array
    {
        $map = [
            'Bar' => 'bar', 'Horizontal bar' => 'bar', 'Line' => 'line', 'Area' => 'line',
            'Pie / donut (part-to-whole only)' => 'pie', 'Table' => 'table', 'Stat highlight' => 'table',
        ];
        $types = [];
        foreach ($labels as $label) {
            if (isset($map[(string) $label])) $types[] = $map[(string) $label];
        }
        return array_values(array_unique($types));
    }

    public static function mapBlockKinds(array $blocks): array
    {
        $map = [
            'Tables' => 'table', 'Charts' => 'chart', 'Fact highlights' => 'stats',
            'Attributed quotes' => 'quote', 'Lists' => 'list', 'Callouts' => 'callout',
            'Inline media' => 'image',
        ];
        $kinds = [];
        foreach ($blocks as $block) {
            if (isset($map[$block])) $kinds[] = $map[$block];
        }
        return $kinds;
    }

    /** Assemble research policy for the AI from configured settings. */
    public static function researchPolicy(array $s): array
    {
        $policy = [];
        if (! empty($s['discovery_mode'])) $policy['discovery_mode'] = $s['discovery_mode'];
        if (! empty($s['source_classes'])) $policy['eligible_source_classes'] = $s['source_classes'];
        if (! empty($s['research_depth'])) $policy['depth'] = $s['research_depth'];
        if (! empty($s['verification_approach'])) $policy['verification'] = $s['verification_approach'];
        if (! empty($s['opinion_policy'])) $policy['expert_opinion'] = $s['opinion_policy'];
        if (! empty($s['background_policy'])) $policy['historical_background'] = $s['background_policy'];
        if (! empty($s['primary_exception'])) $policy['primary_source_rule'] = $s['primary_exception'];
        if (! empty($s['broad_claims_policy'])) $policy['broad_claims'] = $s['broad_claims_policy'];
        if (! empty($s['conflict_policy'])) $policy['conflicting_evidence'] = $s['conflict_policy'];
        if (! empty($s['research_currency'])) $policy['research_currency'] = $s['research_currency'];
        if (! empty($s['trend_lookback_days'])) $policy['trend_lookback_days'] = $s['trend_lookback_days'];

        return $policy;
    }

    /** Assemble media direction for the AI from configured settings. */
    public static function mediaDirection(array $s): array
    {
        $media = [];
        if (! empty($s['cover_style'])) $media['style'] = $s['cover_style'];
        if (! empty($s['cover_aspect'])) $media['aspect_ratio'] = $s['cover_aspect'];
        if (! empty($s['cover_composition'])) $media['composition'] = $s['cover_composition'];
        if (! empty($s['cover_palette'])) $media['palette'] = $s['cover_palette'];
        if (! empty($s['cover_background'])) $media['background'] = $s['cover_background'];
        if (! empty($s['cover_icons'])) $media['icons'] = $s['cover_icons'];
        if (! empty($s['cover_text_overlay'])) $media['text_overlay'] = $s['cover_text_overlay'];
        if (! empty($s['caption_alt_policy'])) $media['caption_alt'] = $s['caption_alt_policy'];

        return $media;
    }

    /** Extract generation-relevant fields from the prototype insights_state blob into flat settings. */
    public static function applyInsightsState(array $settings): array
    {
        $state = $settings['insights_state'] ?? null;
        if (is_string($state)) {
            $state = json_decode($state, true, 512, JSON_THROW_ON_ERROR | JSON_INVALID_UTF8_IGNORE);
        }
        if (! is_array($state) || empty($state)) {
            return $settings;
        }

        $str = static fn (string $key, int $max = 2000): ?string => isset($state[$key]) && is_string($state[$key]) && trim($state[$key]) !== '' ? mb_substr(trim($state[$key]), 0, $max) : null;
        $arr = static fn (string $key): ?array => isset($state[$key]) && is_array($state[$key]) ? $state[$key] : null;
        $num = static fn (string $key): ?int => isset($state[$key]) && is_numeric($state[$key]) ? (int) $state[$key] : null;
        $bool = static fn (string $key): ?bool => isset($state[$key]) ? (bool) $state[$key] : null;

        // Section 1: Editorial Profile → generation context
        if ($v = $str('profile.name', 80)) $settings['publication_name'] = $v;
        if ($v = $str('profile.mission')) $settings['editorial_mission'] = $v;
        if ($v = $arr('profile.audiences')) $settings['target_audiences'] = array_slice(array_filter(array_map('trim', $v)), 0, 20);
        if ($v = $str('profile.geo', 200)) $settings['geographic_coverage'] = $v;
        if ($v = $str('profile.tone', 200)) $settings['editorial_tone'] = $v;
        if ($v = $str('profile.sensitive', 200)) $settings['sensitive_content_policy'] = $v;
        if ($v = $str('profile.jobCoverage', 200)) $settings['job_coverage_policy'] = $v;
        if (($v = $bool('profile.recommendations')) !== null) $settings['learning_recommendations'] = $v;
        if ($v = $arr('profile.extraExclusions')) $settings['excluded_topics'] = implode(', ', array_filter(array_map('trim', $v)));

        // Section 2: Topics & Article Types
        if ($v = $str('topics.rotation', 200)) $settings['topic_rotation_strategy'] = $v;
        if ($v = $num('topics.cooldownDays')) $settings['topic_cooldown'] = max(0, min(30, $v));
        if ($v = $arr('topics.tags')) $settings['preferred_tags'] = implode(', ', array_slice(array_filter(array_map('trim', $v)), 0, 50));
        if ($v = $arr('topics.tagTarget')) $settings['tag_target_range'] = array_map('intval', array_slice($v, 0, 2));
        if ($v = $arr('topics.audienceFocus')) $settings['audience_focus'] = array_slice(array_filter(array_map('trim', $v)), 0, 20);
        if ($v = $str('types.selection', 200)) $settings['article_type_selection'] = $v;
        if ($v = $str('types.lengthDeviation', 200)) $settings['length_deviation_policy'] = $v;
        // Topic table: extract enabled topics as the generation topic pool
        if ($topics = $arr('_topics')) {
            $enabled = array_values(array_filter(array_map(
                static fn ($t) => is_array($t) && ! empty($t['enabled']) && ! empty($t['name']) ? trim($t['name']) : null,
                $topics
            )));
            if ($enabled) $settings['topics'] = $enabled;
        }
        // Article types table: extract enabled types with word ranges
        if ($types = $arr('_types')) {
            $enabledTypes = array_values(array_filter(array_map(
                static fn ($t) => is_array($t) && ! empty($t['enabled']) && ! empty($t['name']) ? $t : null,
                $types
            )));
            if ($enabledTypes) $settings['configured_article_types'] = $enabledTypes;
        }

        // Section 3: Research & Evidence
        if ($v = $str('research.discoveryMode', 200)) $settings['discovery_mode'] = $v;
        if ($v = $arr('research.sourceClasses')) $settings['source_classes'] = array_slice(array_filter(array_map('trim', $v)), 0, 20);
        if ($v = $num('research.candidateTarget')) $settings['candidate_target'] = max(2, min(20, $v));
        if ($v = $num('research.publisherExploreTarget')) $settings['publisher_explore_target'] = max(2, min(10, $v));
        if ($v = $num('research.maxCalls')) $settings['research_max_tool_calls'] = (string) max(1, min(30, $v));
        if ($v = $num('research.alternativePasses')) $settings['research_attempts'] = (string) max(1, min(5, $v));
        if ($v = $num('research.publisherCooldown')) $settings['publisher_cooldown'] = $v;
        if ($v = $num('research.originalityLookback')) $settings['history_days'] = (string) max(7, min(365, $v));
        if ($v = $num('research.similarityThreshold')) $settings['similarity_threshold'] = max(50, min(100, $v));
        if ($v = $arr('research.candidateWeights')) $settings['candidate_weights'] = array_map('intval', array_slice($v, 0, 5));
        if ($v = $str('research.failureAction', 200)) $settings['research_failure_action'] = $v;
        if ($v = $str('research.depth', 200)) $settings['research_depth'] = $v;
        if ($v = $str('research.verification', 200)) $settings['verification_approach'] = $v;
        if ($v = $str('research.discoveryPrompt', 12000)) $settings['discovery_prompt'] = $v;
        if ($v = $str('research.evidencePrompt', 12000)) $settings['evidence_prompt'] = $v;
        if ($v = $num('evidence.newsDays')) $settings['lookback_days'] = (string) max(1, min(30, $v));
        if ($v = $num('evidence.trendDays')) $settings['trend_lookback_days'] = max(7, min(365, $v));
        if (($v = $bool('evidence.evergreen')) !== null) $settings['evergreen_override'] = $v;
        if ($v = $str('evidence.opinion', 200)) $settings['opinion_policy'] = $v;
        if ($v = $str('evidence.background', 200)) $settings['background_policy'] = $v;
        if ($v = $str('evidence.primaryException', 200)) $settings['primary_exception'] = $v;
        if ($v = $str('evidence.broadClaims', 200)) $settings['broad_claims_policy'] = $v;
        if ($v = $str('evidence.conflicts', 200)) $settings['conflict_policy'] = $v;
        if ($v = $str('evidence.unreachable', 200)) $settings['unreachable_source_action'] = $v;
        if ($v = $str('evidence.researchCurrent', 200)) $settings['research_currency'] = $v;

        // Section 4: AI Connections & Budgets
        if ($v = $num('run.concurrency')) $settings['run_concurrency'] = max(1, min(10, $v));
        if ($v = $num('run.retryAttempts')) $settings['retry_attempts'] = max(1, min(10, $v));
        if ($v = $num('run.retryDelay')) $settings['retry_delay'] = max(5, min(300, $v));
        if ($v = $num('run.repairPasses')) $settings['repair_passes'] = max(0, min(3, $v));
        if ($v = $str('run.budgetExceeded', 200)) $settings['budget_exceeded_action'] = $v;
        if ($v = $str('run.backoff', 200)) $settings['retry_backoff'] = $v;
        if ($v = $str('run.fallbackPolicy', 200)) $settings['fallback_policy'] = $v;
        if ($v = $str('budget.currency', 10)) $settings['budget_currency'] = $v;
        if (isset($state['budget.perRun']) && is_numeric($state['budget.perRun'])) $settings['budget_per_run'] = (float) $state['budget.perRun'];
        if (isset($state['budget.perDay']) && is_numeric($state['budget.perDay'])) $settings['budget_per_day'] = (float) $state['budget.perDay'];
        if (isset($state['budget.perMonth']) && is_numeric($state['budget.perMonth'])) $settings['budget_per_month'] = (float) $state['budget.perMonth'];
        if ($v = $num('budget.warningPct')) $settings['budget_warning_pct'] = max(50, min(99, $v));

        // Section 5: Writing & Presentation
        if ($v = $arr('writing.headlineTarget')) $settings['headline_target'] = array_map('intval', array_slice($v, 0, 2));
        if ($v = $arr('writing.summaryTarget')) $settings['summary_target'] = array_map('intval', array_slice($v, 0, 2));
        if ($v = $str('writing.readability', 200)) $settings['readability_level'] = $v;
        if ($v = $str('writing.headings', 200)) $settings['heading_treatment'] = $v;
        if ($v = $arr('writing.blocks')) $settings['supported_blocks'] = array_slice(array_filter(array_map('trim', $v)), 0, 20);
        if ($v = $str('writing.emphasis', 200)) $settings['emphasis_policy'] = $v;
        if ($v = $str('writing.structure', 200)) $settings['article_structure'] = $v;
        if ($v = $str('writing.style', 200)) $settings['writing_style'] = $v;
        if ($v = $str('writing.typography', 100)) $settings['reader_typography'] = $v;
        if ($v = $num('writing.fontSize')) $settings['reader_font_size'] = max(14, min(24, $v));
        if ($v = $arr('writing.chartTypes')) $settings['preferred_chart_types'] = array_slice(array_filter(array_map('trim', $v)), 0, 15);
        if ($v = $str('writing.tablePreference', 200)) $settings['table_preference'] = $v;
        if ($v = $str('writing.quotePreference', 200)) $settings['quote_preference'] = $v;
        if ($v = $str('writing.chartPreference', 200)) $settings['chart_preference'] = $v;
        if ($v = $str('writing.calloutPreference', 200)) $settings['callout_preference'] = $v;
        if ($v = $str('writing.takeaway', 200)) $settings['takeaway_policy'] = $v;
        if ($v = $str('writing.inlineCitations', 200)) $settings['citation_style'] = $v;
        if ($v = $str('writing.sourceList', 200)) $settings['source_list_style'] = $v;
        if ($v = $num('writing.readingSpeed')) $settings['reading_speed'] = max(80, min(300, $v));
        if ($v = $str('writing.editorialInstructions', 12000)) $settings['editorial_instructions'] = $v;

        // Section 6: Quality & Approval
        if ($v = $arr('quality.rubric')) $settings['quality_rubric_weights'] = array_map('intval', array_slice($v, 0, 7));
        if ($v = $num('quality.reviewReadyScore')) $settings['quality_minimum'] = (string) max(0, min(100, $v));
        if (($v = $bool('quality.makerChecker')) !== null) $settings['quality_enabled'] = $v;
        if ($v = $str('quality.workflow', 200)) $settings['approval_workflow'] = $v;
        if ($v = $str('quality.sensitiveHold', 200)) $settings['sensitive_hold_policy'] = $v;
        if ($v = $str('quality.factPrompt', 12000)) $settings['fact_check_instructions'] = $v;
        if ($v = $str('quality.reviewPrompt', 12000)) $settings['review_instructions'] = $v;
        if ($v = $arr('quality.reviewChecklist')) $settings['review_checklist'] = array_slice(array_filter(array_map('trim', $v)), 0, 30);

        // Section 7: Images & Media
        if ($v = $str('media.coverMode', 100)) $settings['cover_mode'] = $v;
        if ($v = $str('media.style', 200)) $settings['cover_style'] = $v;
        if ($v = $str('media.coverAspect', 20)) $settings['cover_aspect'] = $v;
        if ($v = $arr('media.deliveryDimensions')) $settings['cover_dimensions'] = array_map('intval', array_slice($v, 0, 2));
        if ($v = $str('media.prompt', 12000)) $settings['cover_prompt'] = $v;
        if ($v = $str('media.composition', 200)) $settings['cover_composition'] = $v;
        if ($v = $str('media.palette', 200)) $settings['cover_palette'] = $v;
        if ($v = $str('media.background', 200)) $settings['cover_background'] = $v;
        if ($v = $str('media.icons', 200)) $settings['cover_icons'] = $v;
        if ($v = $str('media.text', 200)) $settings['cover_text_overlay'] = $v;
        if ($v = $str('media.coverFailure', 200)) $settings['cover_failure_action'] = $v;
        if ($v = $str('media.coverTiming', 200)) $settings['cover_timing'] = $v;
        if (($v = $bool('media.inlineEnabled')) !== null) $settings['inline_visuals_enabled'] = $v;
        if ($v = $num('media.inlineMax')) $settings['inline_visuals_max'] = max(0, min(5, $v));
        if ($v = $str('media.captionAlt', 200)) $settings['caption_alt_policy'] = $v;
        $coverEnabled = $str('media.coverMode', 100);
        if ($coverEnabled !== null) $settings['cover_enabled'] = $coverEnabled !== 'Manual artwork only';

        // Section 8: Publishing & Access
        if (($v = $bool('publishing.enabled')) !== null) $settings['automation_enabled'] = $v;
        if ($v = $str('publishing.frequency', 50)) {
            $settings['frequency'] = strtolower($v) === 'daily' ? 'daily' : (strtolower($v) === 'weekdays' ? 'daily' : 'weekly');
            $settings['custom_schedule'] = true;
        }
        if ($v = $arr('publishing.days')) {
            $dayMap = ['Sun' => '0', 'Mon' => '1', 'Tue' => '2', 'Wed' => '3', 'Thu' => '4', 'Fri' => '5', 'Sat' => '6'];
            $settings['publish_days'] = array_values(array_filter(array_map(static fn ($d) => $dayMap[$d] ?? null, $v)));
            $settings['custom_schedule'] = true;
        }
        if ($v = $num('publishing.volume')) $settings['articles_per_day'] = (string) max(1, min(10, $v));
        if ($v = $arr('publishing.times')) $settings['publish_times'] = array_slice(array_filter(array_map(static fn ($t) => is_string($t) && preg_match('/^\d{2}:\d{2}$/', $t) ? $t : null, $v)), 0, 10);
        if ($v = $str('publishing.timezone', 50)) $settings['timezone'] = $v;
        if ($v = $num('publishing.leadHours')) $settings['lead_hours'] = (string) max(0, min(48, $v));
        if ($v = $str('publishing.lateApproval', 200)) $settings['late_approval_action'] = $v;
        if ($v = $str('publishing.missedSlots', 200)) $settings['missed_slot_action'] = $v;
        if (($v = $bool('publishing.manual')) !== null) $settings['manual_generation_enabled'] = $v;

        // Section 9: Diagnostics & Monitoring (operational, not generation-relevant)
        if ($v = $str('monitor.logLevel', 100)) $settings['log_level'] = $v;
        if (($v = $bool('monitor.failureAlerts')) !== null) $settings['failure_alerts'] = $v;

        return $settings;
    }

    /** New admissions use the approved template. Old encrypted request snapshots remain unchanged. */
    public static function current(array $settings): array
    {
        $settings = self::applyInsightsState($settings);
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
            'preferred_tags', 'unique_titles', 'title_pattern', 'history_days', 'similarity_threshold', 'report_guidance', 'quality_instructions', 'quality_enabled', 'quality_minimum', 'cover_enabled', 'cover_prompt',
            'publication_name', 'editorial_mission', 'target_audiences', 'geographic_coverage', 'editorial_tone', 'sensitive_content_policy', 'job_coverage_policy',
            'readability_level', 'article_structure', 'writing_style', 'heading_treatment', 'supported_blocks', 'emphasis_policy', 'editorial_instructions',
            'reader_typography', 'reader_font_size', 'preferred_chart_types',
            'table_preference', 'quote_preference', 'chart_preference', 'callout_preference', 'takeaway_policy', 'citation_style', 'source_list_style',
            'headline_target', 'summary_target', 'configured_article_types', 'topic_rotation_strategy',
            'cover_style', 'cover_aspect', 'cover_composition', 'cover_palette', 'cover_background',
            'discovery_mode', 'source_classes', 'research_depth', 'verification_approach', 'opinion_policy',
            'fact_check_instructions', 'review_instructions', 'insights_state',
        ]))));
    }

    public function get(bool $lock = false): array
    {
        $row = DB::table('career_trend_settings')->where('id', 1)->when($lock, fn ($query) => $query->lockForUpdate())->value('settings');

        return array_diff_key(self::current($row ? json_decode($row, true, 512, JSON_THROW_ON_ERROR) : []), array_flip(['research_tool_price_usd', 'research_reserve_usd']));
    }
}
