<?php

namespace App\Domain\Careers\Services;

/** Bounded, separately metered report generation; never replay an unknown outcome. */
final class CareerTrendGeneration
{
    public const RETRYABLE = ['OUTPUT_TRUNCATED', 'TREND_SAFETY_TRUNCATED', 'INVALID_AI_RESPONSE', 'TREND_QUALITY_BELOW_MINIMUM', 'TREND_REPEATED_CONTENT', 'UNVERIFIED_SOURCES', 'TREND_TEMPLATE_MISMATCH', 'INCOMPLETE_AI_RESPONSE', 'PROVIDER_RATE_LIMITED', 'PROVIDER_QUOTA_EXHAUSTED', 'PROVIDER_UNAVAILABLE'];

    public const EVIDENCE_DECISIONS = ['TREND_NO_PUBLISH', 'TREND_NEEDS_REVIEW'];

    /** A refusal to write is not a writing error. Only new evidence can justify another attempt. */
    public static function canResearchDecision(array $current, array $snapshot, int $generationAttempts, int $researchAttempts, bool $alreadyRefreshed): bool
    {
        $limit = min(3, max(1, (int) ($current['research_attempts'] ?? 1)), max(1, (int) ($snapshot['research_attempts'] ?? 1)));
        return ! $alreadyRefreshed && ! empty($current['automatic_research']) && ! empty($snapshot['automatic_research'])
            && ! empty($current['research_retry']) && ! empty($snapshot['research_retry'])
            && $generationAttempts < $limit && $researchAttempts < $limit;
    }

    /** Archive uncertain, inactive drafts without settling their provider requests. */
    public static function canDeleteDraft(string $status, ?string $requestStatus, ?string $coverStatus): bool
    {
        if (in_array($requestStatus, ['reserved', 'queued', 'running'], true) || in_array($coverStatus, ['queued', 'running'], true)) return false;
        return in_array($status, ['failed', 'cancelled', 'pending_review', 'scheduled', 'approved'], true)
            || ($status === 'queued' && $requestStatus === 'provider_status_unknown');
    }

    public static function canCorrect(array $settings, int $attempt, string $code, bool $fallback = false): bool
    {
        // Rate and quota errors are not content defects. Require an explicit retry after recovery.
        if (in_array($code, ['PROVIDER_RATE_LIMITED', 'PROVIDER_QUOTA_EXHAUSTED', 'PROVIDER_UNAVAILABLE'], true)) return false;
        if (empty($settings['research_retry']) || ! in_array($code, self::RETRYABLE, true)) return false;
        $repairCap = isset($settings['repair_passes']) ? max(0, min(5, (int) $settings['repair_passes'])) : null;
        $limit = $repairCap !== null ? max(1, $repairCap + 1) : min(3, max(1, (int) ($settings['research_attempts'] ?? 1)));
        return $attempt < $limit || ($attempt === $limit && $limit >= 3 && $fallback);
    }

    public static function fallbackConfigured(): bool
    {
        $route = app(\App\Domain\AI\Services\AiFeatureRouting::class)->route('trend_draft');
        return $route?->strategy === 'priority_failover' && ! empty($route->backup_credential_id) && ! empty($route->backup_model);
    }

    public static function qualityHeld(?string $json): bool
    {
        $quality = json_decode($json ?? 'null', true);
        return is_array($quality) && isset($quality['score'], $quality['minimum']) && $quality['score'] < $quality['minimum'];
    }

    /** Increase a previously admitted allowance only when that stage actually ran out of tokens. */
    public static function outputAllowance(int $configured, int $minimum, int $retryMaximum, ?int $previous = null, bool $truncated = false): int
    {
        $base = max(1, $configured, $minimum);
        $ceiling = max($base, $retryMaximum);
        $current = max($base, min($ceiling, $previous ?? $base));
        return $truncated ? min($ceiling, $current * 2) : $current;
    }

    public static function safetyAllowance(?int $pinned = null): int
    {
        return max(512, min(4096, $pinned ?? (int) config('pm-ai.trend_generation_safety_tokens', 1024)));
    }

    /** Low writing quality alone is not evidence of missing sources. */
    public static function needsMoreEvidence(?string $qualityJson): bool
    {
        $quality = json_decode($qualityJson ?? 'null', true);
        if (! is_array($quality) || ! self::qualityHeld($qualityJson)) return false;
        $target = (int) ceil((int) $quality['minimum'] / 5);
        foreach (['accuracy', 'credibility'] as $dimension) {
            if (is_int($quality[$dimension] ?? null) && $quality[$dimension] < $target) return true;
        }
        return false;
    }

    /** Fixed validation messages; never store or replay raw rejected content. */
    public const TEMPLATE_RULES = [
        'status' => 'Return exactly ready, needs_review or no_publish.',
        'decision_reason' => 'For a non-ready decision, return article null and a nonempty reason of at most 1000 characters.',
        'ready_article' => 'For ready, return an article object and reason null.',
        'category_type' => 'Choose one allowed category and copy the configured article_type exactly.',
        'language_event_date' => 'Use language en and a real, nonfuture event date in YYYY-MM-DD or YYYY-MM format.',
        'news_event_date' => 'For News Update use the full YYYY-MM-DD original event date.',
        'event_freshness' => 'Choose a development within the configured date window; if none is supported return no_publish.',
        'excluded_topics' => 'Remove configured excluded topics from the headline, summary, tags, section headings and paragraphs. Do not change source metadata.',
        'rotation_topic' => 'Include the pinned rotation topic as one of the distinct tags and keep the report focused on it.',
        'geography_tags' => 'Supply 1–5 geography labels and 3–5 distinct tags (case-insensitive).',
        'label_format' => 'Keep geography and tags nonempty, trimmed, plain text, at most 80 characters each.',
        'source_identity' => 'Use each supplied source ID at most once; copy the matching canonical URL exactly.',
        'source_count' => 'Include at least the configured minimum number of distinct eligible sources, or return no_publish.',
        'section_citations' => 'Every section must cite at least one ID present in the selected sources array.',
        'unused_sources' => 'Every source in the sources array must be cited by at least one article section.',
        'source_metadata' => 'Use supplied source IDs, nonempty publisher/title and a valid nonfuture publication date; titles max 300 characters, publishers max 160.',
        'source_date_match' => 'Copy the actual supplied published_at date (first 10 characters); never substitute an index date.',
        'source_freshness' => 'Only use supplied evidence whose publication dates are inside the configured freshness window.',
        'source_date_precision' => 'News source dates must be full YYYY-MM-DD dates.',
        'source_publisher_match' => 'Copy the publisher verbatim from the matching supplied source.',
        'source_title_match' => 'Copy the report title verbatim from the matching supplied source; do not paraphrase it.',
        'article_structure' => 'Return one or more article_body blocks followed by at most one optional key_takeaway block.',
        'rich_blocks_required' => 'Include at least 2 rich block sections (stats, chart, table, list, quote or callout) alongside article_body prose. Extract numbers into stats blocks, comparisons into tables or charts, and key points into lists or callouts.',
        'article_block' => 'Each article_body block needs nonempty paragraphs; headings are optional and must be concise when used.',
        'takeaway_format' => 'Omit the takeaway or use one final paragraph with null heading and only IDs already cited in the body.',
        'section_order' => 'Use opening, key_findings, why_it_matters, then enabled optional local_relevance and next_steps in that order. Put sources in the separate sources array.',
        'section_format' => 'Opening has null heading and 1–2 paragraphs; key findings has 2–4; impact/local relevance and next steps have 1–3. Other headings must be nonempty and at most 140 characters.',
        'optional_section' => 'Omit optional section kinds absent from report_settings.sections.',
        'key_takeaway' => 'Finish the implications section with a separate 25–60-word evidence-based takeaway after at least one explanatory paragraph.',
        'body_length' => 'Count only section paragraphs: standard 250–400 words (aim 300–330), brief 120–200 words (aim 150–170), editorial 400–600 words (aim 450–550).',
        'cover_fields' => 'When cover_enabled is true provide nonempty image_brief (max 1000 characters) and image_alt (max 300).',
        'headline' => 'Headline must contain 8–16 words and at most 180 characters, plain text. Aim for 10–13 words.',
        'summary' => 'Summary must contain 25–45 words in plain text. Aim for 30–38 words.',
        'plain_text' => 'Each paragraph and heading must be a single nonempty plain-text string, with no newline, HTML, Markdown links, heading marker or URL.',
        'editor_source_urls' => 'Keep original source URLs unchanged.',
        'editor_block_count' => 'Keep the original section and paragraph block structure.',
        'editor_citations' => 'Keep citation blocks unchanged.',
        'editor_heading' => 'Keep section headings present and within the configured length.',
        'editor_paragraph' => 'Do not leave an empty paragraph.',
    ];

    public static function corrective(string $code, ?string $templateRule = null, bool $unified = false): string
    {
        if ($unified && in_array($templateRule, ['section_order', 'section_format', 'optional_section', 'key_takeaway'], true)) {
            $templateRule = 'article_structure';
        }
        if ($unified && $templateRule === 'body_length' && $code === 'TREND_TEMPLATE_MISMATCH') {
            return 'Use 400–600 words in article_body paragraphs only; aim for 450–520. Exclude optional takeaway, headings, summary and citations from the count.';
        }
        return match ($code) {
            'OUTPUT_TRUNCATED', 'INCOMPLETE_AI_RESPONSE', 'TREND_SAFETY_TRUNCATED', 'INVALID_AI_RESPONSE' => 'Keep every selected section concise. Complete the entire JSON object, including required citations and assessment, before ending.',
            'TREND_TEMPLATE_MISMATCH' => 'Follow the required headline, summary, metadata, sections, word limits and source IDs exactly. Return needs_review or no_publish if evidence is insufficient. '.(self::TEMPLATE_RULES[$templateRule ?? ''] ?? ''),
            'UNVERIFIED_SOURCES' => 'Copy source URLs exactly from the supplied evidence. Do not invent or modify links. '.(self::TEMPLATE_RULES[$templateRule ?? ''] ?? ''),
            'TREND_QUALITY_BELOW_MINIMUM' => 'Address weak assessment criteria using the supplied evidence: narrow the scope, cite exact URLs for findings, state limitations, and give specific actions for the configured audience. Assess the revised report honestly; do not inflate scores.',
            'TREND_REPEATED_CONTENT' => 'Correct the identified repeated title or summary. Follow the title instructions, use a specific headline grounded in the evidence, and never repeat a generic report label plus the date. Choose a materially different evidence-supported angle when the summary repeats.',
            default => '',
        };
    }

    /** Separate content decisions from authentication and transport errors. */
    public static function rejectionMessage(?array $diagnostics): string
    {
        $stage = match ($diagnostics['stage'] ?? null) {
            'input' => 'input safety screening',
            'generation' => 'report generation',
            'output' => 'output safety screening',
            default => 'an undetermined processing stage',
        };
        $origin = match ($diagnostics['reason'] ?? null) {
            'classifier_denied' => 'The application safety classifier rejected the content',
            'content_filter', 'SAFETY' => 'The AI provider safety filter stopped the response',
            default => 'The content did not pass a safety check',
        };
        return $origin.' during '.$stage.'. This is not an API key permission error. Review the request guidance and evidence before retrying. If this was a connection test using the built-in sample, inspect the configured model and run history.';
    }

    public static function diagnostics(array $details, object $request, string $code): string
    {
        // Only bounded operational metadata; never store raw provider output or prompts.
        $stage = $details['stage'] ?? 'validation';
        $reason = $details['reason'] ?? null;
        return json_encode([
            'stage' => in_array($stage, ['input','generation','output','validation'], true) ? $stage : 'validation',
            'reason' => in_array($reason, ['max_output_tokens','content_filter','MAX_TOKENS','SAFETY','classifier_denied'], true) ? $reason : null,
            'code' => $code,
            'cause' => in_array($details['cause'] ?? null, ['CONNECTION_TIMEOUT_OR_TRANSPORT', 'UPSTREAM_HTTP_ERROR', 'MISSING_OR_INVALID_USAGE'], true) ? $details['cause'] : null,
            'timeout_seconds' => isset($details['timeout_seconds']) ? max(0, min(300, (int) $details['timeout_seconds'])) : null,
            'http_status' => isset($details['http_status']) && (int) $details['http_status'] >= 100 && (int) $details['http_status'] <= 599 ? (int) $details['http_status'] : null,
            ...(in_array($code, ['TREND_TEMPLATE_MISMATCH', 'UNVERIFIED_SOURCES'], true) && isset(self::TEMPLATE_RULES[$details['template_rule'] ?? '']) ? ['template_rule' => $details['template_rule'], 'template_feedback' => self::TEMPLATE_RULES[$details['template_rule']]] : []),
            ...($code === 'TREND_TEMPLATE_MISMATCH' && ($details['template_rule'] ?? '') === 'body_length' && isset($details['observed_words']) ? ['observed_words' => max(0, (int) $details['observed_words'])] : []),
            'output_tokens' => isset($details['output_tokens']) ? (int) $details['output_tokens'] : null,
            'output_limit' => isset($details['output_limit']) ? (int) $details['output_limit'] : (int) $request->max_output_tokens,
        ], JSON_THROW_ON_ERROR);
    }
}
