<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    public function up(): void
    {
        $groups = [
            'insight_cfg_research_discovery_mode' => ['Open independent web discovery', 'Open web + approved editorial leads', 'Research from supplied references (manual only)'],
            'insight_cfg_research_source_classes' => ['Official non-political statistics', 'Professional associations', 'Bangladesh and international news', 'Academic and university research', 'Independent industry reports', 'Official company announcements', 'Aggregate job market data', 'Attributed expert publications'],
            'insight_cfg_research_failure_action' => ['Try alternate eligible story, then defer', 'Defer immediately and alert editor', 'Return options for editor decision'],
            'insight_cfg_evidence_research_current' => ['Latest applicable edition', 'Latest edition plus comparison with earlier editions', 'Latest peer-reviewed evidence where appropriate'],
            'insight_cfg_evidence_opinion' => ['Attributed and current where meaningful', 'Attribution + independently checked factual claims', 'Exclude expert opinion'],
            'insight_cfg_evidence_background' => ['Allow older context when justified', 'Prefer last 12 months', 'Require editorial exception for older sources'],
            'insight_cfg_evidence_primary_exception' => ['Allow primary source for its own verified finding', 'Require corroboration for every material finding'],
            'insight_cfg_evidence_broad_claims' => ['Independent corroboration required', 'Require at least two independent corroborating sources', 'Require enhanced editorial review plus corroboration'],
            'insight_cfg_evidence_conflicts' => ['Reconcile or hold', 'Seek third independent source then hold if unresolved', 'Escalate immediately to editor'],
            'insight_cfg_evidence_unreachable' => ['Alternative accessible source or defer', 'Defer and notify editor', 'Ask editor to supply accessible evidence'],
            'insight_cfg_evidence_storage_retention' => ['Not configured', '30 days', '90 days', '180 days', '365 days'],
            'insight_cfg_research_depth' => ['Quick (narrow eligible topic)', 'Standard', 'Deep (multiple angles)', 'Comprehensive (editor-led)'],
            'insight_cfg_research_verification' => ['Claim-by-claim + source verification', 'Enhanced numerical and quote cross-check', 'Primary document + independent corroboration', 'Editorial escalation on uncertainty'],
            'insight_cfg_writing_readability' => ['Simple professional English', 'Conversational and easy to read', 'Standard professional', 'Academic-informed, plain language', 'Executive brief'],
            'insight_cfg_writing_headings' => ['AI selects when useful', 'Prefer descriptive headings', 'Short articles: no headings unless needed', 'Require logical section headings'],
            'insight_cfg_writing_blocks' => ['Paragraphs', 'Headings 2–3', 'Bold & italic', 'Lists', 'Semantic links', 'Tables', 'Fact highlights', 'Attributed quotes', 'Charts', 'Callouts', 'Inline media'],
            'insight_cfg_writing_emphasis' => ['Selective', 'Minimal', 'Bold key facts and terms', 'Emphasis for key numbers only'],
            'insight_cfg_writing_table_preference' => ['Auto when useful', 'Prefer tables for comparable data', 'Text-first; tables only when essential', 'Disable optional tables'],
            'insight_cfg_writing_quote_preference' => ['Auto, verified only', 'Prefer verified expert quotes when material', 'Avoid optional quotes', 'Exclude direct quotations'],
            'insight_cfg_writing_chart_preference' => ['Auto, verified structured data only', 'Prefer charts for trends and comparisons', 'Tables first', 'Disable optional charts'],
            'insight_cfg_writing_callout_preference' => ['Auto when useful', 'Highlight key facts', 'Highlight limitations and context', 'Avoid optional callouts'],
            'insight_cfg_writing_takeaway' => ['Auto / optional', 'Prefer practical takeaway when relevant', 'Prefer clear closing synthesis', 'No dedicated takeaway section'],
            'insight_cfg_writing_inline_citations' => ['Meaningful clickable anchor text', 'Clickable publisher attribution', 'Clickable parenthetical author/date'],
            'insight_cfg_writing_source_list' => ['Consolidated unique clickable source titles', 'Grouped by source class', 'Ordered by first appearance', 'Ordered by publication date'],
            'insight_cfg_writing_structure' => ['AI selects appropriate structure', 'Inverted pyramid (news)', 'Context → evidence → analysis', 'Problem → practical guidance', 'Question and answer (explainers)', 'Case study narrative'],
            'insight_cfg_writing_style' => ['Natural editorial', 'News report', 'Magazine feature', 'Evidence-led analysis', 'How-to guide', 'Concise executive briefing', 'Narrative case study'],
            'insight_cfg_writing_typography' => ['System sans-serif', 'Inter-style sans-serif', 'Humanist sans-serif', 'Serif editorial', 'High-readability serif'],
            'insight_cfg_writing_chart_types' => ['Bar', 'Horizontal bar', 'Line', 'Area', 'Scatter', 'Pie / donut (part-to-whole only)', 'Table', 'Stat highlight', 'Timeline', 'Process diagram'],
            'insight_cfg_quality_sensitive_hold' => ['Enhanced review required', 'Two-person review for sensitive stories', 'Exclude sensitive but otherwise eligible stories'],
            'insight_cfg_quality_soft_override' => ['Reason + authorized editor', 'Require second reviewer', 'Disallow soft exceptions'],
            'insight_cfg_quality_workflow' => ['Single authorized editor + separate release permission', 'Author → editor → publisher', 'Author → fact checker → editor → publisher', 'Two independent editors → publisher'],
        ];
        foreach ($groups as $category => $options) {
            foreach ($options as $index => $option) {
                DB::table('master_data_options')->insertOrIgnore([
                    'category' => $category,
                    'value' => $option,
                    'label' => $option,
                    'sort_order' => ($index + 1) * 10,
                    'is_active' => true,
                    'created_at' => now(),
                    'updated_at' => now(),
                ]);
            }
        }
    }

    public function down(): void
    {
        // Keep administrator-maintained choices.
    }
};
