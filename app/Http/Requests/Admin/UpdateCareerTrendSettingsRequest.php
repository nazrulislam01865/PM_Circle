<?php

namespace App\Http\Requests\Admin;

use App\Domain\AI\Services\AiAdminAccess;
use App\Domain\AI\Services\TrendAiConnection;
use App\Domain\Careers\Services\CareerTrendSettings;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

final class UpdateCareerTrendSettingsRequest extends FormRequest
{
    public function authorize(): bool
    {
        if (! $this->user()?->is_admin) {
            return false;
        }
        app(AiAdminAccess::class)->authorize($this->user(), 'ai.manage_editorial');

        return true;
    }

    public function withValidator($validator): void
    {
        $validator->after(function ($validator): void {
            if (in_array($this->input('settings_section'), [null, 'ai'], true) && $this->has('keywords') && ! $validator->errors()->has('keywords')
                && count(CareerTrendSettings::keywords(['keywords' => (string) $this->input('keywords')])) > CareerTrendSettings::MAX_ROTATION_ENTRIES) {
                $validator->errors()->add('keywords', 'Enter up to '.CareerTrendSettings::MAX_ROTATION_ENTRIES.' distinct keywords.');
            }
            if ($this->input('settings_section') === 'ai' && ! $validator->errors()->any()) {
                if ($this->has(['beginner','intermediate','advanced']) && array_sum($this->only(['beginner','intermediate','advanced'])) !== 100) $validator->errors()->add('beginner', 'The difficulty mix must total 100%.');
                if ($this->has('topics') && ! $this->input('topics') && ! CareerTrendSettings::keywords(['keywords'=>(string) $this->input('keywords')])) $validator->errors()->add('topics', 'Add at least one topic or keyword.');
            }
            if (! $this->has('generation_mode') || $this->input('settings_section') === 'content' || $validator->errors()->any()) return;
            $times = $this->input('publish_times', []);
            $mode = $this->input('generation_mode');
            if (($mode === 'single' && count($times) !== 1) || ($mode === 'multiple' && count($times) < 2)) {
                $validator->errors()->add('publish_times', 'Choose one time for Single or two to three distinct times for Multiple.');
            }
        });
    }

    public function rules(): array
    {
        $rules = [
            'settings_section' => ['sometimes', Rule::in(['content','ai','schedule'])],
            'automation_enabled' => ['sometimes', 'boolean'],
            'automatic_research' => ['sometimes', 'boolean'],
            'rss_enabled' => ['sometimes', 'boolean'],
            'rss_urls' => ['sometimes', 'nullable', 'string', 'max:10000'],
            'research_max_tool_calls' => ['sometimes','integer','min:1','max:10'],
            'research_daily_limit' => ['sometimes','integer','min:1','max:100'],
            'research_retry' => ['sometimes', 'boolean'],
            'quality_enabled' => ['sometimes', 'boolean'],
            'unique_titles' => ['sometimes', 'boolean'],
            'preferred_domains' => ['sometimes', 'nullable', 'string', 'max:10000'],
            'topic_cooldown' => ['sometimes','required','integer','min:0','max:30'],
            'similarity_threshold' => ['sometimes','required','integer','min:50','max:100'],
            'beginner' => ['sometimes','required','integer','min:0','max:100'],
            'intermediate' => ['sometimes','required','integer','min:0','max:100'],
            'advanced' => ['sometimes','required','integer','min:0','max:100'],
            'report_guidance' => ['sometimes','required','string','max:10000'],
            'quality_instructions' => ['sometimes', 'required', 'string', 'max:10000'],
            'cover_enabled' => ['sometimes', 'boolean'],
            'evergreen_override' => ['sometimes', 'boolean'],
            'cover_prompt' => ['sometimes', 'nullable', 'string', 'max:10000'],
            'keywords' => ['sometimes', 'nullable', 'string', 'max:10000'],
            'preferred_tags' => ['sometimes', 'nullable', 'string', 'max:10000'],
            'excluded_topics' => ['sometimes', 'nullable', 'string', 'max:10000'],
            'template_title' => ['sometimes', 'required', 'string', 'max:10000'],
            'template_tone' => ['sometimes', 'required', 'string', 'max:10000'],
            'template_summary' => ['sometimes', 'required', 'string', 'max:10000'],
            'template_body' => ['sometimes', 'required', 'string', 'max:10000'],
            'ai_provider' => ['required', Rule::in(array_keys(TrendAiConnection::providers()))],
            'publish_time' => ['required', 'date_format:H:i'],
            'publish_days' => ['required_with:generation_mode', 'array', 'list', 'min:1', 'max:7'],
            'publish_days.*' => ['required', 'string', 'distinct', Rule::in(['0','1','2','3','4','5','6'])],
            'publish_times' => ['required_with:generation_mode', 'array', 'list', 'min:1', 'max:3'],
            'publish_times.*' => ['required', 'distinct', 'date_format:H:i'],
            'title_pattern' => ['required', 'string', 'max:160'],
            'include_source_links' => ['required', 'boolean'],
            'include_source_dates' => ['required', 'boolean'],
            'insights_state' => ['sometimes', 'json', 'max:500000'],
            // Prototype configuration fields mapped from insights_state via BACKEND_MAP
            'publication_name' => ['sometimes', 'nullable', 'string', 'max:80'],
            'editorial_mission' => ['sometimes', 'nullable', 'string', 'max:2000'],
            'editorial_tone' => ['sometimes', 'nullable', 'string', 'max:200'],
            'geographic_coverage' => ['sometimes', 'nullable', 'string', 'max:200'],
            'sensitive_content_policy' => ['sometimes', 'nullable', 'string', 'max:200'],
            'job_coverage_policy' => ['sometimes', 'nullable', 'string', 'max:200'],
            'learning_recommendations' => ['sometimes', 'boolean'],
            'topic_rotation_strategy' => ['sometimes', 'nullable', 'string', 'max:200'],
            'discovery_mode' => ['sometimes', 'nullable', 'string', 'max:200'],
            'research_depth' => ['sometimes', 'nullable', 'string', 'max:200'],
            'verification_approach' => ['sometimes', 'nullable', 'string', 'max:200'],
            'trend_lookback_days' => ['sometimes', 'nullable', 'integer', 'min:7', 'max:365'],
            'opinion_policy' => ['sometimes', 'nullable', 'string', 'max:200'],
            'readability_level' => ['sometimes', 'nullable', 'string', 'max:200'],
            'article_structure' => ['sometimes', 'nullable', 'string', 'max:200'],
            'writing_style' => ['sometimes', 'nullable', 'string', 'max:200'],
            'editorial_instructions' => ['sometimes', 'nullable', 'string', 'max:12000'],
            'approval_workflow' => ['sometimes', 'nullable', 'string', 'max:200'],
            'fact_check_instructions' => ['sometimes', 'nullable', 'string', 'max:12000'],
            'review_instructions' => ['sometimes', 'nullable', 'string', 'max:12000'],
            'cover_style' => ['sometimes', 'nullable', 'string', 'max:200'],
            'cover_aspect' => ['sometimes', 'nullable', 'string', 'max:20'],
            'cover_composition' => ['sometimes', 'nullable', 'string', 'max:200'],
            'cover_palette' => ['sometimes', 'nullable', 'string', 'max:200'],
            'budget_per_run' => ['sometimes', 'nullable', 'numeric', 'min:0'],
            'budget_per_day' => ['sometimes', 'nullable', 'numeric', 'min:0'],
            'budget_per_month' => ['sometimes', 'nullable', 'numeric', 'min:0'],
            'budget_warning_pct' => ['sometimes', 'nullable', 'integer', 'min:50', 'max:99'],
            'retry_attempts' => ['sometimes', 'nullable', 'integer', 'min:1', 'max:10'],
            'retry_delay' => ['sometimes', 'nullable', 'integer', 'min:5', 'max:300'],
            'repair_passes' => ['sometimes', 'nullable', 'integer', 'min:0', 'max:3'],
            'run_concurrency' => ['sometimes', 'nullable', 'integer', 'min:1', 'max:10'],
            'lead_hours' => ['sometimes', 'nullable', 'string', 'max:10'],
        ];
        foreach (CareerTrendSettings::SECTION_GUIDANCE as $key => $default) {
            $rules[$key] = match ($key) {
                'template_article_body' => ['sometimes', 'required', 'string'],
                'template_key_takeaway' => ['sometimes', 'nullable', 'string'],
                default => ['sometimes', 'required', 'string', 'max:10000'],
            };
        }
        foreach (CareerTrendSettings::OPTIONS as $key => $choices) {
            if ($key === 'topics') {
                $rules[$key] = ['sometimes', 'array', 'list', 'max:'.CareerTrendSettings::MAX_ROTATION_ENTRIES];
                $rules[$key.'.*'] = ['required', 'string', 'max:160', 'distinct:ignore_case', 'regex:/^[^\p{C}<>]*[\p{L}\p{N}][^\p{C}<>]*$/uD'];
                continue;
            }
            $allowed = Rule::in(array_map('strval', array_keys($choices)));
            if ($key === 'sections') {
                $rules[$key] = ['required', 'array', 'min:1', 'max:6'];
                $rules[$key.'.*'] = ['required', 'string', 'distinct', Rule::in([...array_keys($choices), 'opening', 'key_findings', 'why_it_matters', 'local_relevance', 'next_steps', 'executive_summary', 'hiring_signals', 'skills', 'actions'])];
            } else {
                $rules[$key] = [in_array($key, ['max_sources','history_days','quality_minimum','research_attempts','article_type','article_length','articles_per_day','generation_mode','crawl_frequency'], true) ? 'sometimes' : 'required', 'string', $allowed];
            }
        }

        // The Insights configuration uses continuous ranges for these fields;
        // the legacy Career Trends form used fixed dropdown choices.
        if ($this->has('insights_state')) {
            $rules['lookback_days'] = ['sometimes', 'integer', 'min:1', 'max:30'];
            $rules['history_days'] = ['sometimes', 'integer', 'min:7', 'max:365'];
            $rules['quality_minimum'] = ['sometimes', 'integer', 'min:0', 'max:100'];
            $rules['research_max_tool_calls'] = ['sometimes', 'integer', 'min:1', 'max:30'];
        }

        $section = $this->input('settings_section');
        if (is_string($section) && CareerTrendSettings::sectionFields($section)) {
            $fields = [...CareerTrendSettings::sectionFields($section), 'settings_section', 'insights_state'];
            $rules = array_filter($rules, fn ($key) => in_array(explode('.', $key)[0], $fields, true), ARRAY_FILTER_USE_KEY);
            // Section-based saves send only the visible sub-tab's fields;
            // downgrade all top-level 'required' to 'sometimes' so absent
            // fields keep their stored value instead of triggering validation.
            foreach ($rules as $key => &$fieldRules) {
                if (!str_contains($key, '.') && isset($fieldRules[0]) && $fieldRules[0] === 'required') {
                    $fieldRules[0] = 'sometimes';
                }
            }
            unset($fieldRules);
            if ($section === 'schedule') $rules['generation_mode'][0] = 'required';
            if ($section === 'ai') {
                $rules['generation_mode'][0] = 'required_with:publish_days,publish_times';
                foreach (['frequency', 'timezone', 'lead_hours', 'publishing_mode'] as $field) {
                    if (isset($rules[$field])) $rules[$field][0] = 'required_with:generation_mode';
                }
            }
        }
        return $rules;
    }
}
