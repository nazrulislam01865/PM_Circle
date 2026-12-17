import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = path => readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8');

test('nine-step Insights settings save through a typed section contract', () => {
    const page = read('resources/js/pages/admin/InsightsConfiguration.tsx');
    const request = read('app/Http/Requests/Admin/UpdateCareerTrendSettingsRequest.php');
    const controller = read('app/Http/Controllers/Admin/AI/CareerTrendSettingsController.php');
    assert.match(page, /settings_section: 'configuration'/);
    assert.match(page, /configuration_section: sectionIndex/);
    assert.match(page, /configuration_json: JSON\.stringify/);
    assert.match(request, /configuration_json/);
    assert.match(controller, /InsightsConfiguration::apply/);
    assert.match(controller, /lockForUpdate/);
});

test('validation is rendered at its field and the shared AI connection editor is reused', () => {
    const page = read('resources/js/pages/admin/InsightsConfiguration.tsx');
    assert.match(page, /data-field-key=\{fieldKey\} aria-invalid=\{Boolean\(error\)\}/);
    assert.match(page, /<small className="pm-admin-error" role="alert">\{error\}<\/small>/);
    assert.match(page, /<ConnectionPanel feature="career-trends"/);
    assert.match(page, /<EditorialImageConnectionPicker sharedWith="Daily Challenge"/);
    assert.doesNotMatch(page, /onClick=\{\(\) => save\('ai'/);
});

test('saved configuration is projected into research, writing, quality, media and publishing', () => {
    const service = read('app/Domain/Careers/Services/InsightsConfiguration.php');
    for (const key of ['excluded_topics','preferred_tags','research_max_tool_calls','history_days','lookback_days','template_body','quality_instructions','quality_minimum','cover_enabled','cover_prompt','automation_enabled','publish_days','publish_times']) {
        assert.ok(service.includes(`$settings['${key}']`), key);
    }
    assert.match(read('app/Domain/AI/Services/AiGateway.php'), /report_settings\.configuration_guidance/);
    assert.match(read('app/Domain/AI/Providers/OpenAiTrendResearchProvider.php'), /configuration_guidance/);
});
