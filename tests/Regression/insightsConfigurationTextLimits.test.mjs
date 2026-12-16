import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const read = path => readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8');

test('Insights configuration text supports 10000 characters in the editor and request', () => {
    const page = read('resources/js/pages/admin/CareerTrendSettings.tsx');
    const request = read('app/Http/Requests/Admin/UpdateCareerTrendSettingsRequest.php');
    assert.match(page, /const CONFIG_TEXT_MAX_LENGTH = 10000;/);
    assert.match(page, /maxLength=\{key==='template_article_body'\|\|key==='template_key_takeaway'\?undefined:CONFIG_TEXT_MAX_LENGTH\}/);
    for (const field of ['rss_urls', 'preferred_domains', 'report_guidance', 'quality_instructions', 'cover_prompt', 'keywords', 'preferred_tags', 'excluded_topics', 'template_title', 'template_tone', 'template_summary', 'template_body']) {
        assert.match(request, new RegExp(`'${field}' => \\[[^\\n]*'max:10000'\\]`));
    }
    assert.match(request, /'template_article_body' => \['sometimes', 'required', 'string'\]/);
    assert.match(request, /'template_key_takeaway' => \['sometimes', 'nullable', 'string'\]/);
    assert.match(request, /default => \['sometimes', 'required', 'string', 'max:10000'\]/);
    assert.match(request, /'max:160', 'distinct:ignore_case'/);
    assert.match(request, /'min:50','max:100'/);
    assert.match(page, /id="insight-topics" rows=\{5\} value=/);
});


test('Publisher suggestions have no fixed domain count cap and retain syntax validation', () => {
    const controller = read('app/Http/Controllers/Admin/AI/CareerTrendSettingsController.php');
    const research = read('app/Domain/AI/Providers/OpenAiTrendResearchProvider.php');
    const page = read('resources/js/pages/admin/CareerTrendSettings.tsx');
    const start = controller.indexOf("foreach (['preferred_domains'] as $field)");
    const end = controller.indexOf('$urls = ', start);
    assert.ok(start >= 0 && end > start);
    const validation = controller.slice(start, end);
    assert.match(validation, /count\(array_unique\(array_map\('strtolower', \$raw\)\)\) !== count\(\$domains\)/);
    assert.doesNotMatch(validation, /count\(\$domains\)\s*(?:>=|>)/);
    assert.doesNotMatch(validation, /up to 16|array_slice/);
    assert.match(research, /'suggested_publishers'=>CareerTrendResearch::domains\(\$settings\['preferred_domains'\]/);
    assert.match(page, /There is no fixed domain count limit/);
});
